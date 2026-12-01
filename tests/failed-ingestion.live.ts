import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppError, closeDatabase, database, digest, env } from '../backend/core/db.ts';
import { chunks, documents, fetchCorpusPage, ingest } from '../backend/core/ingest.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';

loadMcpConfiguration({ loadTenantKey: false });
env('MONGODB_URI');
env('MONGODB_DB');
const voyageKey = process.env.VOYAGE_API_KEY;
assert.ok(voyageKey, 'Voyage runtime configuration must be provisioned.');

const tenantId = `ingest-failure-${randomUUID()}`;
const rawCredential = randomBytes(32).toString('base64url');
const apiKeyHash = digest(rawCredential);
const identity = { tenantId, roles: ['admin'] };
const registry = database().collection('tenants');
let provisioned = false;

try {
  assert.equal(await registry.findOne({ tenantId }), null, 'isolated tenant ID must be unused');
  await registry.insertOne({ tenantId, apiKeyHash, roles: ['admin'], createdAt: new Date() });
  provisioned = true;

  const source = await fetchCorpusPage('https://docs.nitrostack.ai/docs/getting-started/overview');
  delete process.env.VOYAGE_API_KEY;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let failure: unknown;
    try { await ingest(identity, 'failure-verification', source); }
    catch (error) { failure = error; }
    assert.ok(failure instanceof AppError);
    assert.equal(failure.code, 'configuration_missing');
    const saved = await documents().findOne({ tenantId, collectionId: 'failure-verification' });
    assert.ok(saved, 'failed document state must persist in Atlas');
    assert.equal(saved.status, 'failed');
    assert.equal(saved.source.url, source.source.url);
    assert.equal(await chunks().countDocuments({ tenantId }), 0, 'failed staged chunks must be cleaned');
    console.log(`Real Atlas failure attempt ${attempt}: failed status persisted and staged chunks were absent.`);
  }
} finally {
  if (voyageKey) process.env.VOYAGE_API_KEY = voyageKey;
  if (provisioned) {
    await chunks().deleteMany({ tenantId });
    await documents().deleteMany({ tenantId });
    await registry.deleteOne({ tenantId, apiKeyHash });
    assert.equal(await registry.findOne({ tenantId }), null, 'only this run-owned test tenant is removed');
  }
  await closeDatabase();
}
