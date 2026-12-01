import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { authenticate, closeDatabase, database, digest, env } from '../backend/core/db.ts';
import { chunks, documents, fetchCorpusPage, ingest, refreshStatus } from '../backend/core/ingest.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';

loadMcpConfiguration({ loadTenantKey: false });
env('MONGODB_URI');
env('MONGODB_DB');
env('VOYAGE_API_KEY');

const tenantId = `redaction-${randomUUID()}`;
const collectionId = `redaction-${randomBytes(8).toString('hex')}`;
const testKey = randomBytes(32).toString('base64url');
const apiKeyHash = digest(testKey);
const registry = database().collection('tenants');
const previousPatterns = process.env.REDACT_PATTERNS;
let registered = false;

try {
  assert.equal(await registry.findOne({ tenantId }), null);
  await registry.insertOne({ tenantId, apiKeyHash, roles: ['admin'], createdAt: new Date() });
  registered = true;
  const identity = await authenticate(`Bearer ${testKey}`);
  assert.equal(identity.tenantId, tenantId);

  const source = await fetchCorpusPage('https://docs.nitrostack.ai/docs/getting-started/how-nitrostack-works');
  const originalText = source.pages.map(page => page.text).join('\n');
  assert.match(originalText, /NitroStack/, 'The real documentation page must contain the configured redaction target.');
  assert.ok(source.source.title.includes('NitroStack'), 'The real source title must exercise title redaction.');
  process.env.REDACT_PATTERNS = 'NitroStack';
  const result = await ingest(identity, collectionId, source);
  assert.equal(result.changed, true);

  let status = result.status;
  for (let attempt = 0; attempt < 45 && status !== 'indexed'; attempt++) {
    status = (await refreshStatus(identity, result.documentId)).status;
    if (status !== 'indexed') await delay(2000);
  }
  assert.equal(status, 'indexed', 'Redacted real content must become visible in both Atlas indexes.');
  const saved = await documents().findOne({ _id: result.documentId, tenantId, collectionId, status: 'indexed' });
  assert.ok(saved);
  assert.equal(saved.source.title.includes('NitroStack'), false, 'The source title must be redacted before storage.');
  const storedChunks = await chunks().find({ tenantId, collectionId, documentId: result.documentId, version: saved.version }).toArray();
  assert.ok(storedChunks.length > 0);
  assert.ok(storedChunks.some(chunk => chunk.text.includes('[REDACTED]')));
  assert.ok(storedChunks.every(chunk => !chunk.text.includes('NitroStack')), 'Unredacted text must not be stored or embedded.');
  const usage = await database().collection('usage').findOne({ tenantId, provider: 'voyage', operation: 'ingest' },
    { projection: { _id: 0, model: 1, tokens: 1 } });
  assert.ok(usage && typeof usage.tokens === 'number', 'Voyage usage must come from the real provider response.');
  console.log(JSON.stringify({ test: 'live-redaction', status, source: source.source.url,
    storedChunks: storedChunks.length, provider: 'voyage', model: usage.model, tokens: usage.tokens }));
} finally {
  if (previousPatterns === undefined) delete process.env.REDACT_PATTERNS;
  else process.env.REDACT_PATTERNS = previousPatterns;
  if (registered) {
    await chunks().deleteMany({ tenantId, collectionId });
    await documents().deleteMany({ tenantId, collectionId });
    await database().collection('usage').deleteMany({ tenantId });
    await registry.deleteOne({ tenantId, apiKeyHash });
    assert.equal(await chunks().countDocuments({ tenantId, collectionId }), 0);
    assert.equal(await documents().countDocuments({ tenantId, collectionId }), 0);
    assert.equal(await database().collection('usage').countDocuments({ tenantId }), 0);
    assert.equal(await registry.countDocuments({ tenantId }), 0);
  }
  await closeDatabase();
}
