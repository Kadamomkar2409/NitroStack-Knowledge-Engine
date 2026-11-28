import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { authenticateKeyHash, closeDatabase, database, digest, embeddingModel, env } from '../backend/core/db.ts';
import type { Identity } from '../backend/core/db.ts';
import { chunks, documents, refreshStatus, tenantFilter } from '../backend/core/ingest.ts';
import { answerFromRetrieval, search, searchInput } from '../backend/core/retrieval.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { updateTestVault } from '../tests/security-vault.ts';

type Label = { id: string; type: string; query: string; url: string; section: string; expectedWorkspace?: 'b' };
const catalogue = JSON.parse(await readFile(fileURLToPath(new URL('../eval/milestone-6-questions.json', import.meta.url)), 'utf8')) as Label[];
assert.equal(catalogue.length, 100);
const counts = catalogue.reduce<Record<string, number>>((result, row) => ({ ...result, [row.type]: (result[row.type] || 0) + 1 }), {});
assert.deepEqual(Object.entries(counts).sort(),
  [['cross-tenant', 20], ['exact', 25], ['multilingual', 10], ['paraphrase', 20], ['semantic', 25]].sort());

loadMcpConfiguration({ loadTenantKey: false });
for (const name of ['MONGODB_URI', 'MONGODB_DB', 'VOYAGE_API_KEY', 'OPENROUTER_API_KEY', 'LLM_MODEL']) env(name);
assert.equal(embeddingModel(), 'voyage-4', 'Smoke test must reuse the current voyage-4 corpus embeddings.');

const run = randomBytes(12).toString('hex');
const vaultTarget = `KnowledgeEngine-MCP-STDIO-Test-${run}-a`;
const workspaceA = `m6-${run}-a`, workspaceB = `m6-${run}-b`, collection = `m6-${run}`;
const testKey = randomBytes(32).toString('base64url');
const now = new Date();
const namespace = { tenantId: { $in: [workspaceA, workspaceB] } };
const db = database();
let identityA: Identity | undefined;
let identityB: Identity | undefined;
let vaultWritten = false;
let retainedRunId: string | undefined;
const providerOrigin = new URL(process.env.VOYAGE_API_BASE || 'https://ai.mongodb.com/v1').origin;
const nativeFetch = globalThis.fetch;
let voyageNextStart = 0;
let voyageQueue = Promise.resolve();
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin !== providerOrigin) return nativeFetch(input, init);
  const dispatched = voyageQueue.then(async () => {
    await delay(Math.max(0, voyageNextStart - performance.now()));
    const started = performance.now();
    const response = await nativeFetch(input, init);
    voyageNextStart = performance.now() + (response.status === 429 ? 61_000 : 22_001);
    return response;
  });
  voyageQueue = dispatched.then(() => {}, () => {});
  return dispatched;
};

function copyRows(sourceDocs: any[], sourceChunks: any[], tenantId: string, urls: Set<string>) {
  const selectedDocs = sourceDocs.filter(document => urls.has(document.source.url));
  const docCopies: any[] = [];
  const chunkCopies: any[] = [];
  const ids = new Map<string, string>();
  for (const source of selectedDocs) {
    const version = randomUUID();
    const id = digest(JSON.stringify([tenantId, collection, source.source.url]));
    docCopies.push({ ...source, _id: id, tenantId, collectionId: collection, version,
      status: 'pending', createdAt: now, updatedAt: now });
    const matching = sourceChunks.filter(chunk => chunk.documentId === source._id && chunk.version === source.version);
    matching.forEach((chunk, index) => {
      const newId = `${version}:${index}`;
      ids.set(`${source.source.url}\n${chunk.sectionPath}`, newId);
      chunkCopies.push({ ...chunk, _id: newId, tenantId, collectionId: collection, documentId: id, version,
        createdAt: now, updatedAt: now });
    });
  }
  return { docCopies, chunkCopies, ids };
}

async function waitUntilIndexed(testIdentity: Identity, ids: string[]) {
  for (const id of ids) {
    for (let attempt = 0; attempt < 45; attempt++) {
      const status = await refreshStatus(testIdentity, id);
      if (status.status === 'indexed') break;
      if (attempt === 44) throw new Error('Atlas did not expose the isolated evaluation document in both existing indexes.');
      await delay(2000);
    }
  }
}

try {
  assert.equal(await db.collection('tenants').countDocuments(namespace), 0);
  assert.equal(await documents().countDocuments(namespace), 0);
  assert.equal(await chunks().countDocuments(namespace), 0);
  await updateTestVault(vaultTarget, testKey);
  vaultWritten = true;
  const keyHash = await readWorkspaceCredentialHash(vaultTarget);
  const reportOwner = await authenticateKeyHash(await readWorkspaceCredentialHash());
  await db.collection('tenants').insertMany([
    { tenantId: workspaceA, apiKeyHash: keyHash, roles: ['admin'], createdAt: now },
    { tenantId: workspaceB, apiKeyHash: digest(randomBytes(32).toString('base64url')), roles: ['admin'], createdAt: now },
  ]);
  identityA = await authenticateKeyHash(keyHash);
  identityB = await authenticateKeyHash((await db.collection('tenants').findOne({ tenantId: workspaceB }))!.apiKeyHash as string);
  assert.equal(identityA.tenantId, workspaceA);
  assert.equal(identityB.tenantId, workspaceB);

  const sourceDocs = await documents().find({ ...tenantFilter(await authenticateKeyHash(await readWorkspaceCredentialHash())),
    collectionId: 'nitrostack-docs', status: 'indexed', embeddingModel: 'voyage-4' }).toArray();
  const sourceChunks = await chunks().find({ tenantId: (await authenticateKeyHash(await readWorkspaceCredentialHash())).tenantId,
    collectionId: 'nitrostack-docs', embeddingModel: 'voyage-4' }).toArray();
  const datasetUrls = [...new Set(catalogue.map(row => row.url))];
  const sourceByUrl = new Map(sourceDocs.map(doc => [doc.source.url, doc]));
  assert.ok(datasetUrls.every(url => sourceByUrl.has(url)), 'Every question must reference a real indexed source document.');
  for (const row of catalogue) {
    const doc = sourceByUrl.get(row.url)!;
    const match = sourceChunks.find(chunk => chunk.documentId === doc._id && chunk.version === doc.version && chunk.sectionPath === row.section);
    assert.ok(match, `Dataset label ${row.id} must resolve to a real active Atlas chunk.`);
  }

  const settingsUrl = 'https://docs.nitrostack.ai/docs/cloud/settings';
  const aRows = copyRows(sourceDocs, sourceChunks, workspaceA, new Set(datasetUrls.filter(url => url !== settingsUrl)));
  const bRows = copyRows(sourceDocs, sourceChunks, workspaceB, new Set([settingsUrl]));
  await documents().insertMany([...aRows.docCopies, ...bRows.docCopies]);
  await chunks().insertMany([...aRows.chunkCopies, ...bRows.chunkCopies], { ordered: true });
  await waitUntilIndexed(identityA, aRows.docCopies.map(doc => doc._id));
  await waitUntilIndexed(identityB, bRows.docCopies.map(doc => doc._id));
  const resolved = catalogue.map(row => {
    const refs = row.expectedWorkspace === 'b' ? bRows : aRows;
    const document = refs.docCopies.find(doc => doc.source.url === row.url);
    const chunkId = refs.ids.get(`${row.url}\n${row.section}`);
    assert.ok(document && chunkId, `Dataset reference ${row.id} resolves to the isolated run copy.`);
    return { ...row, expected: [{ documentId: document._id, chunkId, sourceUrl: row.url, sectionPath: row.section }] };
  });
  await db.collection('eval_questions').insertMany(resolved.map(row => ({ tenantId: workspaceA, runId: `m6-smoke-${run}`,
    questionId: row.id, question: row.query, type: row.type, expected: row.expected,
    expectedTenantId: row.expectedWorkspace === 'b' ? workspaceB : workspaceA, createdAt: now })));

  const positive = catalogue.find(row => row.id === 'exact-01')!;
  const positiveOptions = searchInput({ query: positive.query, collection, topK: 10, mode: 'hybrid', rerank: true,
    rerankModel: 'rerank-3-lite', candidates: 12 });
  const started = performance.now();
  const retrieval = await search(identityA, positiveOptions);
  const answer = await answerFromRetrieval(identityA, positiveOptions, retrieval, undefined);
  const elapsedMs = Math.round(performance.now() - started);
  const expectedA = resolved.find(row => row.id === positive.id)!.expected[0];
  const ranking = retrieval.results.map((row, index) => ({ row, index })).filter(item => item.row.chunkId === expectedA.chunkId);
  const recallAt10 = ranking.length ? 1 : 0;
  const ndcgAt10 = ranking.length ? 1 / Math.log2(ranking[0].index + 2) : 0;
  assert.ok(retrieval.results.length > 0);
  assert.ok(ranking.length > 0, 'The verified expected chunk must appear in the smoke retrieval top 10.');
  assert.ok(answer.answer && answer.citations.length > 0, 'OpenRouter must return a cited grounded answer for a real NitroStack passage.');
  assert.ok(answer.citations.some(citation => citation.documentId === expectedA.documentId && citation.chunkId === expectedA.chunkId),
    'The generated answer must cite the expected real Atlas chunk.');
  const runDocumentIds = new Set(aRows.docCopies.map(doc => doc._id));
  assert.ok(answer.citations.every(citation => runDocumentIds.has(citation.documentId) && aRows.docCopies.some(doc =>
    doc._id === citation.documentId && doc.source.url === citation.source.url)),
  'All answer citations must resolve to real documents owned by the isolated workspace.');
  assert.ok(answer.citations.some(citation => citation.documentId === expectedA.documentId),
    'At least one answer citation must point to the labeled expected source.');
  const foreign = catalogue.find(row => row.id === 'cross-tenant-01')!;
  const foreignOptions = searchInput({ query: foreign.query, collection, topK: 10, mode: 'hybrid' });
  const ownerControl = await search(identityB, foreignOptions);
  const denied = await search(identityA, foreignOptions);
  const expectedB = resolved.find(row => row.id === foreign.id)!.expected[0];
  assert.ok(ownerControl.results.some(row => row.documentId === expectedB.documentId), 'Workspace B must retrieve its own real source.');
  assert.ok(denied.results.every(row => row.documentId !== expectedB.documentId && row.chunkId !== expectedB.chunkId),
    'Workspace A must not receive Workspace B document or chunk references.');

  const usage = await db.collection('usage').find({ tenantId: workspaceA }, { projection: { provider: 1, operation: 1, model: 1, tokens: 1, cost: 1, _id: 0 } }).toArray();
  assert.ok(usage.some(item => item.provider === 'voyage' && item.operation === 'search' && item.model === 'voyage-4' && item.tokens !== null && item.cost !== null));
  assert.ok(usage.some(item => item.provider === 'voyage' && item.operation === 'rerank' && item.model === 'rerank-3-lite' && item.tokens !== null && item.cost !== null));
  assert.ok(usage.some(item => item.provider === 'openrouter' && item.operation === 'answer'));
  const metrics = { questions: 1, recallAt10, ndcgAt10, groundedAnswerAccuracy: answer.answer && answer.citations.length ? 1 : 0,
    p50Ms: elapsedMs, p95Ms: elapsedMs, costPerQuery: retrieval.usage.every(row => row.cost !== null) ?
      retrieval.usage.reduce((sum, row) => sum + (row.cost || 0), 0) : null,
    providerUsage: usage, citationCount: answer.citations.length, crossTenantLeakage: false };
  const config = { runId: `m6-smoke-${run}`, smoke: true, mode: 'hybrid', rerank: true, rerankModel: 'rerank-3-lite',
    embeddingModel: 'voyage-4', collection, candidateLimit: 12, questionIds: [positive.id], datasetSize: catalogue.length };
  const inserted = await db.collection('eval_runs').insertOne({ tenantId: reportOwner.tenantId, timestamp: new Date(), config, metrics });
  retainedRunId = String(inserted.insertedId);
  const stored = await db.collection('eval_runs').findOne({ _id: inserted.insertedId });
  assert.equal(stored?.metrics?.crossTenantLeakage, false);
  assert.equal(await db.collection('eval_questions').countDocuments({ runId: `m6-smoke-${run}` }), 100);
  console.log(JSON.stringify({ status: 'smoke-passed', datasetQuestions: catalogue.length, verifiedDocumentChunkLabels: resolved.length,
    positiveCitationCount: answer.citations.length, crossTenantOwnerControl: 'passed', crossTenantLeakage: false,
    metrics: { recallAt10, ndcgAt10, groundedAnswerAccuracy: metrics.groundedAnswerAccuracy, elapsedMs, costPerQuery: metrics.costPerQuery },
    providerUsage: usage.map(row => ({ provider: row.provider, operation: row.operation, model: row.model, tokens: row.tokens, cost: row.cost })),
    storedRunId: retainedRunId }));
} finally {
  globalThis.fetch = nativeFetch;
  await Promise.allSettled([
    chunks().deleteMany(namespace), documents().deleteMany(namespace),
    db.collection('usage').deleteMany(namespace), db.collection('eval_questions').deleteMany(namespace),
    db.collection('tenants').deleteMany(namespace),
  ]);
  if (vaultWritten) await updateTestVault(vaultTarget);
  const clean = await Promise.all([
    chunks().countDocuments(namespace), documents().countDocuments(namespace), db.collection('usage').countDocuments(namespace),
    db.collection('eval_questions').countDocuments(namespace), db.collection('tenants').countDocuments(namespace),
  ]);
  assert.deepEqual(clean, [0, 0, 0, 0, 0], 'All smoke fixtures and credentials must be removed.');
  if (retainedRunId) {
    const stored = await db.collection('eval_runs').findOne({ 'config.runId': `m6-smoke-${run}` });
    assert.ok(stored, 'The isolated measured smoke result is retained in Atlas after fixture cleanup.');
  }
  await closeDatabase();
}
