import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { authenticateKeyHash, closeDatabase, database, digest, embeddingModel } from '../backend/core/db.ts';
import type { Identity } from '../backend/core/db.ts';
import { chunks, documents, refreshStatus, tenantFilter } from '../backend/core/ingest.ts';
import { embed } from '../backend/core/providers.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { updateTestVault } from '../tests/security-vault.ts';

type Label = { id: string; url: string; section: string; expectedWorkspace?: string };
const runId = process.env.EVAL_RUN_ID;
if (!/^[a-f0-9]{24}$/.test(runId || '')) throw new Error('Set EVAL_RUN_ID to a fresh 24-character lowercase hex value.');
if (!process.argv.includes('--prepare-approved')) throw new Error('Evaluation corpus provisioning requires approval after the smoke report.');
const callerTenant = `m6-${runId}-a`, foreignTenant = `m6-${runId}-b`, collection = `m6-${runId}`;
const targetA = `KnowledgeEngine-MCP-STDIO-Test-${runId}-a`, targetB = `KnowledgeEngine-MCP-STDIO-Test-${runId}-b`;
const namespace = { tenantId: { $in: [callerTenant, foreignTenant] } };
loadMcpConfiguration({ loadTenantKey: false });
const db = database();
const sourceIdentity = await authenticateKeyHash(await readWorkspaceCredentialHash());
const labels = JSON.parse(await readFile(fileURLToPath(new URL('../eval/milestone-6-questions.json', import.meta.url)), 'utf8')) as Label[];
assert.equal(labels.length, 100);
const urls = [...new Set(labels.map(row => row.url))];
const sourceDocs = await documents().find({ ...tenantFilter(sourceIdentity), collectionId: 'nitrostack-docs', status: 'indexed',
  embeddingModel: 'voyage-4', 'source.url': { $in: urls } }).toArray();
const sourceChunks = await chunks().find({ tenantId: sourceIdentity.tenantId, collectionId: 'nitrostack-docs', embeddingModel: 'voyage-4',
  documentId: { $in: sourceDocs.map(doc => doc._id) } }).toArray();
const docByUrl = new Map(sourceDocs.map(doc => [doc.source.url, doc]));
for (const row of labels) {
  const doc = docByUrl.get(row.url);
  assert.ok(doc && sourceChunks.some(chunk => chunk.documentId === doc._id && chunk.version === doc.version && chunk.sectionPath === row.section),
    `Dataset label ${row.id} must reference an existing real Atlas chunk.`);
}
if (embeddingModel() !== 'voyage-4') throw new Error('The source corpus must remain at voyage-4 for vector reuse.');

const nativeFetch = globalThis.fetch;
const voyageOrigin = new URL(process.env.VOYAGE_API_BASE || 'https://ai.mongodb.com/v1').origin;
let nextStart = 0;
let queue = Promise.resolve();
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== voyageOrigin) return nativeFetch(input, init);
  const operation = queue.then(async () => {
    await delay(Math.max(0, nextStart - performance.now()));
    const response = await nativeFetch(input, { ...init, signal: AbortSignal.timeout(18_000) });
    nextStart = performance.now() + (response.status === 429 ? 61_000 : 22_001);
    return response;
  });
  queue = operation.then(() => undefined, () => undefined);
  return operation;
};

const generatedKeys = [randomBytes(32).toString('base64url'), randomBytes(32).toString('base64url')];
let vaultA = false, vaultB = false, success = false;
try {
  if (await db.collection('tenants').countDocuments(namespace) || await documents().countDocuments(namespace) ||
      await chunks().countDocuments(namespace) || await db.collection('usage').countDocuments(namespace)) {
    throw new Error('The chosen evaluation namespace already contains data; use a fresh run ID.');
  }
  await updateTestVault(targetA, generatedKeys[0]); vaultA = true;
  await updateTestVault(targetB, generatedKeys[1]); vaultB = true;
  const keyHashes = [await readWorkspaceCredentialHash(targetA), await readWorkspaceCredentialHash(targetB)];
  await db.collection('tenants').insertMany([
    { tenantId: callerTenant, apiKeyHash: keyHashes[0], roles: ['admin'], createdAt: new Date() },
    { tenantId: foreignTenant, apiKeyHash: keyHashes[1], roles: ['admin'], createdAt: new Date() },
  ]);
  const identities = [await authenticateKeyHash(keyHashes[0]), await authenticateKeyHash(keyHashes[1])];
  const selected = sourceDocs.flatMap(doc => {
    const isForeign = doc.source.url === 'https://docs.nitrostack.ai/docs/cloud/settings';
    const identityIndex = isForeign ? 1 : 0;
    return [{ doc, identity: identities[identityIndex], tenantId: identityIndex ? foreignTenant : callerTenant }];
  });
  const now = new Date();

  for (const model of ['voyage-4', 'voyage-4-lite', 'voyage-4-large']) {
    process.env.EMBEDDING_MODEL = model;
    const chunkRows: { source: typeof sourceChunks[number]; tenantId: string; identity: Identity; documentId: string; version: string }[] = [];
    const documentRows = selected.map(({ doc, identity, tenantId }) => {
      const version = randomUUID();
      const documentId = digest(JSON.stringify([tenantId, collection, doc.source.url, model]));
      const roleVisibility = doc.visibility;
      for (const source of sourceChunks.filter(row => row.documentId === doc._id && row.version === doc.version)) {
        chunkRows.push({ source, tenantId, identity, documentId, version });
      }
      return { ...doc, _id: documentId, tenantId, collectionId: collection, version, embeddingModel: model,
        status: 'pending' as const, createdAt: now, updatedAt: now, visibility: roleVisibility };
    });
    let embeddings = new Map<string, number[]>();
    if (model === 'voyage-4') {
      embeddings = new Map(chunkRows.map(row => [`${row.tenantId}:${row.documentId}:${row.source._id}`, row.source.embedding]));
    } else {
      const generated: number[][] = [];
      for (let offset = 0; offset < chunkRows.length; offset += 32) {
        const batch = chunkRows.slice(offset, offset + 32);
        const response = await embed(identities[0], batch.map(row => row.source.text), 'document');
        generated.push(...response.vectors);
      }
      embeddings = new Map(chunkRows.map((row, index) => [`${row.tenantId}:${row.documentId}:${row.source._id}`, generated[index]]));
    }
    const insertedChunks = chunkRows.map((row, index) => ({ ...row.source,
      _id: `${row.version}:${index}`, documentId: row.documentId, tenantId: row.tenantId, collectionId: collection,
      version: row.version, embeddingModel: model, embedding: embeddings.get(`${row.tenantId}:${row.documentId}:${row.source._id}`)!,
      createdAt: now, updatedAt: now }));
    await documents().insertMany(documentRows);
    await chunks().insertMany(insertedChunks, { ordered: true });
    for (const row of documentRows) {
      const identity = identities[row.tenantId === foreignTenant ? 1 : 0];
      for (let attempt = 0; attempt < 45; attempt++) {
        const status = await refreshStatus(identity, row._id);
        if (status.status === 'indexed') break;
        if (attempt === 44) throw new Error(`Atlas indexing timed out for ${model}.`);
        await delay(2000);
      }
    }
    for (const label of labels) {
      const owner = label.expectedWorkspace === 'b' ? foreignTenant : callerTenant;
      const matchingDoc = await documents().findOne({ tenantId: owner, collectionId: collection, embeddingModel: model,
        status: 'indexed', 'source.url': label.url });
      assert.ok(matchingDoc && await chunks().findOne({ tenantId: owner, collectionId: collection, embeddingModel: model,
        documentId: matchingDoc._id, version: matchingDoc.version, sectionPath: label.section }),
      `Label ${label.id} must resolve to a real isolated chunk for ${model}.`);
    }
  }
  success = true;
  console.log(JSON.stringify({ status: 'evaluation-corpus-prepared', runId, collection, callerWorkspace: callerTenant,
    foreignWorkspace: foreignTenant, models: ['voyage-4', 'voyage-4-lite', 'voyage-4-large'],
    sourceDocuments: sourceDocs.length, sourceChunks: sourceChunks.length, alternateEmbeddingRequests: Math.ceil(sourceChunks.length / 32) * 2,
    credentialsStoredInWindowsCredentialManager: true }));
} finally {
  process.env.EMBEDDING_MODEL = 'voyage-4';
  globalThis.fetch = nativeFetch;
  if (!success) {
    await Promise.allSettled([chunks().deleteMany(namespace), documents().deleteMany(namespace), db.collection('usage').deleteMany(namespace),
      db.collection('eval_questions').deleteMany(namespace), db.collection('eval_checkpoints').deleteMany(namespace), db.collection('tenants').deleteMany(namespace)]);
    if (vaultA) await updateTestVault(targetA);
    if (vaultB) await updateTestVault(targetB);
  }
  await closeDatabase();
}
