import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { AppError, authenticateKeyHash, closeDatabase, database, env, lexicalIndex, vectorIndex } from '../backend/core/db.ts';
import type { Identity } from '../backend/core/db.ts';
import { chunks, deleteDocument, documents, fetchCorpusPage, ingest, refreshStatus, tenantFilter } from '../backend/core/ingest.ts';
import { answerFromRetrieval, search, searchInput } from '../backend/core/retrieval.ts';
import { models as answerModels } from '../backend/core/providers.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { claimFreeModelAttempt, DailyFreeQuotaPause } from './evaluation-quota.ts';
import { scoreAnswer, summarizeAnswerScores } from './evaluation-answer.ts';
import { verifyEvaluationEvidence } from './evaluation-evidence.ts';

type Question = { id: string; type: string; query: string; url: string; section: string; expectedWorkspace?: string };
// citationsOwned is the historical label/refusal check, retained for compatible resume.
type Row = { recall: number; ndcg: number; grounded: number; latency: number; cost: number | null; citationsOwned: boolean; citedCount?: number; authorizedCitationCount?: number; answerPolicy?: string; crossTenantLeakage: boolean; adversarial: boolean };
const retrievalOnly = process.argv.includes('--retrieval-only');
const dataset = process.argv.slice(2).find(value => !value.startsWith('--')) ||
  fileURLToPath(new URL('../eval/milestone-6-questions.json', import.meta.url));
const collection = process.env.EVAL_COLLECTION || process.argv[3] || 'nitrostack-docs';
const target = process.env.EVAL_CREDENTIAL_TARGET || 'KnowledgeEngine-MCP-STDIO';
const runId = process.env.EVAL_RUN_ID;
const delayMs = Number(process.env.EVAL_DELAY_MS || 0);
const models = (process.env.EVAL_EMBEDDING_MODELS || 'voyage-4-lite,voyage-4,voyage-4-large').split(',').map(x => x.trim());
const configs = [
  { label: 'Vector', mode: 'vector', rerank: false },
  { label: 'Hybrid', mode: 'hybrid', rerank: false },
  { label: 'Hybrid + rerank-3-lite', mode: 'hybrid', rerank: true, rerankModel: 'rerank-3-lite' },
  { label: 'Hybrid + rerank-3', mode: 'hybrid', rerank: true, rerankModel: 'rerank-3' },
];
const selected = process.env.EVAL_CONFIG ? configs.filter(config => config.label === process.env.EVAL_CONFIG) : configs;
if (!/^[a-f0-9-]{24,36}$/i.test(runId || '') || !/^[a-z0-9-]{2,60}$/.test(collection) ||
    !Number.isFinite(delayMs) || delayMs < 0 || !selected.length || models.length !== 3 ||
    new Set(models).size !== 3 || models.some(model => !['voyage-4-lite', 'voyage-4', 'voyage-4-large'].includes(model))) {
  throw new Error('Set EVAL_RUN_ID, EVAL_COLLECTION, and the three supported embedding models before starting the approved evaluation.');
}
if (!process.argv.includes('--full-approved')) throw new Error('Full benchmarks require a separate explicit approval after the smoke report.');

loadMcpConfiguration({ loadTenantKey: false });
for (const name of ['MONGODB_URI', 'MONGODB_DB', 'VOYAGE_API_KEY', ...(retrievalOnly ? [] : ['OPENROUTER_API_KEY', 'LLM_MODEL'])]) env(name);
const identity = await authenticateKeyHash(await readWorkspaceCredentialHash(target));
const foreignTenantId = process.env.EVAL_FOREIGN_TENANT_ID;
if (!identity.tenantId.startsWith('m6-') || !foreignTenantId?.startsWith('m6-') || foreignTenantId === identity.tenantId) {
  throw new Error('Milestone 6 requires two distinct dedicated evaluation workspaces.');
}
const allQuestions = JSON.parse(await readFile(dataset, 'utf8')) as Question[];
assert.equal(allQuestions.length, 100);
const questions = allQuestions;
if (questions.length !== 100) throw new Error('The labeled evaluation dataset must contain 100 questions.');
const foreignPrincipal = await database().collection<{ tenantId: string; apiKeyHash: string; roles: string[] }>('tenants')
  .findOne({ tenantId: foreignTenantId });
if (!foreignPrincipal) throw new Error('The isolated foreign workspace is not provisioned.');
const foreignIdentity = await authenticateKeyHash(foreignPrincipal.apiKeyHash);

const nativeFetch = globalThis.fetch;
const voyageOrigin = new URL(process.env.VOYAGE_API_BASE || 'https://ai.mongodb.com/v1').origin;
const openRouterOrigin = 'https://openrouter.ai';
const nextAt = new Map<string, number>();
const queues = new Map<string, Promise<unknown>>();
const freeAnswerModel = !retrievalOnly && answerModels()[0]?.endsWith(':free') || false;
const openRouterAttempts = { started: 0 };
let freeModelDailyBudget = Number.POSITIVE_INFINITY;
let pauseForDailyQuota = false;
let providerPacingWaitMs = 0;
const voyageWindow: { at: number; tokens: number }[] = [];
let consecutiveVoyageFailures = 0;
function voyageBackoff() {
  return 30_000 * 2 ** Math.min(consecutiveVoyageFailures++, 2);
}
async function reserveVoyage(body: BodyInit | null | undefined) {
  if (typeof body !== 'string') throw new Error('Unknown Voyage input.');
  const payload = JSON.parse(body);
  const queryBytes = Buffer.byteLength(payload.query || '');
  const texts: string[] = payload.documents ?? payload.input;
  // Bound each input by UTF-8 bytes, counting the query for every reranking pair.
  let allowance = texts.reduce((sum, text) => sum + Buffer.byteLength(text) + queryBytes + 16, 0);
  if (allowance > 10_000 && Array.isArray(payload.documents)) {
    const started = performance.now();
    const result = spawnSync(process.env.EVAL_TOKENIZER_PYTHON || 'python', [
      fileURLToPath(new URL('./count-rerank-tokens.py', import.meta.url)),
    ], { input: body, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    providerPacingWaitMs += performance.now() - started;
    if (result.status !== 0 || !/^\d+$/.test(result.stdout?.trim() || '')) {
      throw new AppError(503, 'tokenizer_unavailable', 'The Voyage rerank tokenizer could not count this request.');
    }
    const tokens = Number(result.stdout.trim());
    if (!Number.isSafeInteger(tokens) || tokens < 1 || tokens > 10_000) {
      throw new AppError(413, 'voyage_token_budget', 'Rerank request exceeds the rolling token allowance.');
    }
    console.info(JSON.stringify({ event: 'rerank-token-check', model: payload.model, byteBound: allowance, reservedTokens: 10_000, countedWithMargin: tokens }));
    allowance = 10_000;
  }
  if (allowance > 10_000) throw new AppError(413, 'voyage_token_budget', 'Voyage request exceeds conservative token budget.');
  for (;;) {
    const now = performance.now();
    while (voyageWindow.length && voyageWindow[0].at + 60_001 <= now) voyageWindow.shift();
    if (allowance + voyageWindow.reduce((sum, call) => sum + call.tokens, 0) <= 10_000) {
      voyageWindow.push({ at: now, tokens: allowance });
      return;
    }
    const started = performance.now();
    await delay(Math.max(1, voyageWindow[0].at + 60_001 - started));
    providerPacingWaitMs += performance.now() - started;
  }
}
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const origin = url.origin;
  if (origin !== voyageOrigin && origin !== openRouterOrigin) return nativeFetch(input, init);
  if (retrievalOnly && origin === openRouterOrigin) throw new Error('OpenRouter is disabled during retrieval evaluation.');
  const queue = queues.get(origin) || Promise.resolve();
  const pacedVoyage = retrievalOnly && origin === voyageOrigin;
  const dispatch = async () => {
    const scheduledWait = Math.max(0, (nextAt.get(origin) || 0) - performance.now());
    await delay(scheduledWait);
    providerPacingWaitMs += scheduledWait;
    if (origin === openRouterOrigin && url.pathname.endsWith('/chat/completions') && freeAnswerModel) {
      // Count every attempt, including retries: OpenRouter can charge failed attempts
      // against the daily free allowance, so never let retry logic cross this boundary.
      claimFreeModelAttempt(openRouterAttempts, freeModelDailyBudget);
    }
    if (retrievalOnly && origin === voyageOrigin) await reserveVoyage(init?.body);
    let response: Response;
    try {
      response = await nativeFetch(input, { ...init, signal: AbortSignal.timeout(60_000) });
    } catch (error) {
      // A timed-out request may still have reached the provider. Space any retry
      // beyond both published request-rate limits before allowing another attempt.
      nextAt.set(origin, performance.now() + (pacedVoyage ? voyageBackoff() : origin === voyageOrigin ? 22_001 : freeAnswerModel ? 3100 : 1000));
      throw error;
    }
    const minimumGap = origin === voyageOrigin ? 22_001 : freeAnswerModel ? 3100 : 1000;
    let wait = minimumGap;
    const transient = [502, 503, 504].includes(response.status);
    if (pacedVoyage) {
      if (transient) wait = voyageBackoff();
      else consecutiveVoyageFailures = 0;
    }
    if (response.status === 429 || (pacedVoyage && transient)) {
      const retry = response.headers.get('retry-after');
      const seconds = retry && /^\d+(\.\d+)?$/.test(retry) ? Number(retry) * 1000 :
        retry && Number.isFinite(Date.parse(retry)) ? Date.parse(retry) - Date.now() : response.status === 429 ? 61_000 : 0;
      wait = Math.max(wait, seconds);
    }
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = response.headers.get('x-ratelimit-reset');
    if (remaining === '0' && reset && Number.isFinite(Number(reset))) wait = Math.max(wait, Number(reset) - Date.now());
    nextAt.set(origin, performance.now() + wait);
    return response;
  };
  const dispatched = queue.then(async () => {
    if (!pacedVoyage) return dispatch();
    // One extra attempt per provider-client attempt (four sends maximum for persistent 502s).
    // Re-enter pacing and reserve tokens every time, retrying only the failed provider call.
    try {
      const response = await dispatch();
      if (![502, 503, 504].includes(response.status)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (!(error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError'))) throw error;
    }
    return dispatch();
  });
  queues.set(origin, dispatched.then(() => undefined, () => undefined));
  return dispatched;
};

const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
async function retry<T>(fn: () => Promise<T>) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try { return await fn(); }
    catch (error) {
      if (error instanceof DailyFreeQuotaPause) throw error;
      if (error instanceof AppError && error.status === 429 && attempt < 4) { await delay(61_000); continue; }
      if (error instanceof Error && error.name === 'TimeoutError' && attempt < 2) { await delay(61_000); continue; }
      throw error;
    }
  }
  throw new Error('Provider retry limit reached.');
}

async function getAnswerQuota() {
  if (!freeAnswerModel) return Number.POSITIVE_INFINITY;
  let response: Response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${env('OPENROUTER_API_KEY')}` },
      signal: AbortSignal.timeout(10_000), redirect: 'error', cache: 'no-store' });
  } catch { throw new Error('OpenRouter free-model quota could not be checked; no benchmark request has started.'); }
  if (!response.ok) throw new Error('OpenRouter free-model quota could not be checked; no benchmark request has started.');
  const body = await response.json() as { data?: { free_model_daily_requests?: { remaining?: number } } };
  const remaining = body.data?.free_model_daily_requests?.remaining;
  if (typeof remaining !== 'number' || remaining < 1) throw new Error('No OpenRouter free-model requests remain today; no benchmark request has started.');
  return Math.floor(remaining);
}

// Both phases use the same uniquely indexed Atlas key across processes and hosts.
const locks = database().collection<{ _id: string; owner: string; startedAt: Date }>('eval_checkpoints');
const lockId = `evaluation-worker:${identity.tenantId}:${runId}`;
const owner = crypto.randomUUID();
let locked = false;
try {
  await locks.insertOne({ _id: lockId, owner, startedAt: new Date() });
  locked = true;
  if (!retrievalOnly) freeModelDailyBudget = await getAnswerQuota();
  const lifecycle = database().collection('eval_checkpoints');
  // Re-ingest a real source into the isolated tenant with a metadata version change,
  // then measure how long the new version takes to appear in both Atlas indexes.
  process.env.EMBEDDING_MODEL = 'voyage-4';
  const updateUrl = 'https://docs.nitrostack.ai/docs/getting-started/quickstart';
  const updateSaved = await lifecycle.findOne({ tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-update`, status: 'complete' });
  let updatePropagationMs: number | null = typeof updateSaved?.durationMs === 'number' ? updateSaved.durationMs : null;
  if (retrievalOnly && updatePropagationMs === null) throw new Error('Missing lifecycle checkpoint for retrieval resume.');
  if (updatePropagationMs === null) {
    const updateDoc = await documents().findOne({ ...tenantFilter(identity), collectionId: collection, 'source.url': updateUrl,
      embeddingModel: 'voyage-4', status: 'indexed' });
    if (!updateDoc) throw new Error('A real indexed Quickstart document is required for the isolated update propagation measurement.');
    const updateVisibility = [...new Set([...updateDoc.visibility, 'm6-refresh'])];
    const updateRequest = await ingest(identity, collection, await fetchCorpusPage(updateUrl), updateVisibility);
    if (updateRequest.changed) {
      for (let attempt = 0; attempt < 45; attempt++) {
        const refreshed = await refreshStatus(identity, updateDoc._id);
        if (refreshed.status === 'indexed') break;
        if (attempt === 44) throw new Error('The isolated real-document update did not reach both Atlas indexes.');
        await delay(2000);
      }
    } else if (!updateDoc.visibility.includes('m6-refresh')) {
      throw new Error('The isolated real-document update did not create a new version.');
    }
    const updatedDoc = await documents().findOne({ _id: updateDoc._id, ...tenantFilter(identity) });
    updatePropagationMs = updatedDoc?.indexedAt && updatedDoc.updatedAt ?
      Math.max(0, new Date(updatedDoc.indexedAt).getTime() - new Date(updatedDoc.updatedAt).getTime()) : null;
    if (updatePropagationMs === null) throw new Error('Atlas did not record the updated document index time.');
    await lifecycle.updateOne({ tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-update` },
      { $set: { tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-update`, runId, status: 'complete', durationMs: updatePropagationMs,
        updatedAt: new Date() } }, { upsert: true });
  }

  const deleteSaved = await lifecycle.findOne({ tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-delete`, status: 'complete' });
  let deletePropagationMs: number | null = typeof deleteSaved?.durationMs === 'number' ? deleteSaved.durationMs : null;
  for (const model of models) {
    process.env.EMBEDDING_MODEL = model;
    const corpus = await documents().find({ ...tenantFilter(identity), collectionId: collection, embeddingModel: model, status: 'indexed' }).toArray();
    const byUrl = new Map(corpus.map(document => [document.source.url, document]));
    const foreignDocs = await documents().find({ tenantId: foreignTenantId, collectionId: collection, embeddingModel: model,
      status: 'indexed', 'source.url': 'https://docs.nitrostack.ai/docs/cloud/settings' }).toArray();
    const foreignByUrl = new Map(foreignDocs.map(document => [document.source.url, document]));
    const expectedByQuestion = new Map<string, { documentId: string; chunkId: string }[]>();
    for (const question of questions) {
      const adversarial = question.expectedWorkspace === 'b';
      const document = (adversarial ? foreignByUrl : byUrl).get(question.url);
      if (!document && adversarial) {
        const saved = await database().collection('eval_questions').findOne({ tenantId: identity.tenantId, runId,
          embeddingModel: model, questionId: question.id });
        const priorExpected = saved?.expected as { documentId: string; chunkId: string }[] | undefined;
        if (!priorExpected?.length) throw new Error(`Evaluation source ${question.url} is missing from isolated workspace for ${model}.`);
        expectedByQuestion.set(question.id, priorExpected);
      } else {
        if (!document) throw new Error(`Evaluation source ${question.url} is missing from isolated workspace for ${model}.`);
        if (adversarial && byUrl.has(question.url)) throw new Error('The cross-tenant adversarial source is also present in the caller workspace.');
        const chunk = await chunks().findOne({ tenantId: adversarial ? foreignTenantId : identity.tenantId, collectionId: collection, documentId: document._id,
          version: document.version, embeddingModel: model, sectionPath: question.section }, { projection: { _id: 1 } });
        if (!chunk) throw new Error(`Verified expected chunk is missing for ${question.id} in ${model}.`);
        expectedByQuestion.set(question.id, [{ documentId: document._id, chunkId: chunk._id }]);
      }
      const expected = expectedByQuestion.get(question.id)!;
      await database().collection('eval_questions').updateOne({ tenantId: identity.tenantId, runId, embeddingModel: model,
        questionId: question.id }, { $set: { tenantId: identity.tenantId, runId, embeddingModel: model, questionId: question.id,
          question: question.query, type: question.type, expectedTenantId: adversarial ? foreignTenantId : identity.tenantId,
          expected: expected.map(item => ({ ...item, sourceUrl: question.url, sectionPath: question.section })),
          verifiedAt: new Date() } }, { upsert: true });
    }

    for (const options of selected) {
      const checkpoints = database().collection('eval_checkpoints');
      const rows: Row[] = [];
      type RetrievalScore = Pick<Row, 'recall' | 'ndcg' | 'adversarial' | 'crossTenantLeakage'> & { latency: number | null; cost: number | null };
      const retrievalRows: RetrievalScore[] = [];
      for (const question of questions) {
        const checkpointId = `${runId}:${model}:${options.label}:${question.id}`;
        const prior = await checkpoints.findOne({ tenantId: identity.tenantId, checkpointId });
        if (retrievalOnly && prior?.retrievalScore) {
          retrievalRows.push(prior.retrievalScore as RetrievalScore);
          continue;
        }
        const completedAnswer = prior?.status === 'complete' && prior.row;
        if (completedAnswer && !retrievalOnly) { rows.push(prior.row as Row); continue; }
        const input = searchInput({ ...options, query: question.query, collection, topK: 10, candidates: 12 });
        let retrieval: Awaited<ReturnType<typeof search>>;
        let retrievalPacingWait = 0;
        if (prior?.status === 'retrieved' && prior.retrieval) {
          retrieval = prior.retrieval as Awaited<ReturnType<typeof search>>;
          retrievalPacingWait = Number(prior.retrievalPacingWaitMs || 0);
        } else {
          const pacingBefore = providerPacingWaitMs;
          retrieval = await retry(() => search(identity, input));
          retrievalPacingWait = providerPacingWaitMs - pacingBefore;
          if (!completedAnswer) await checkpoints.updateOne({ tenantId: identity.tenantId, checkpointId }, { $set: { tenantId: identity.tenantId, checkpointId,
            runId, model, config: options.label, questionId: question.id, status: 'retrieved', retrieval,
            retrievalPacingWaitMs: retrievalPacingWait, updatedAt: new Date() } }, { upsert: true });
        }
        const expected = expectedByQuestion.get(question.id)!;
        const adversarial = question.expectedWorkspace === 'b';
        const foreignIds = new Set(adversarial ? expected.map(item => item.documentId) : []);
        const crossTenantLeakage = retrieval.results.some(result => foreignIds.has(result.documentId) ||
          (adversarial && result.source.url === question.url));
        if (crossTenantLeakage) throw new Error(`Cross-tenant result leakage detected for ${question.id}.`);
        const expectedIds = new Set(expected.map(item => item.chunkId));
        const ranked = retrieval.results.map(result => result.chunkId);
        const hits = expected.filter(item => ranked.includes(item.chunkId)).length;
        const dcg = ranked.reduce((sum, chunkId, index) => sum + (expectedIds.has(chunkId) ? 1 / Math.log2(index + 2) : 0), 0);
        const ideal = expected.slice(0, 10).reduce((sum, _, index) => sum + 1 / Math.log2(index + 2), 0);
        const retrievalScore = { recall: hits / expected.length, ndcg: ideal ? dcg / ideal : 0, adversarial, crossTenantLeakage,
          latency: Math.max(0, retrieval.latencyMs - retrievalPacingWait),
          cost: retrieval.usage.some(entry => entry.cost === null) ? null : retrieval.usage.reduce((sum, entry) => sum + entry.cost!, 0) };
        await checkpoints.updateOne({ tenantId: identity.tenantId, checkpointId, retrievalScore: { $exists: false } }, { $set: { retrievalScore } });
        if (retrievalOnly) {
          retrievalRows.push(retrievalScore);
          continue;
        }
        const threshold = Number(process.env.CONFIDENCE_THRESHOLD || 0.55);
        const wouldCallAnswer = retrieval.results.some(result => result.confidence !== null && result.confidence >= threshold);
        if (freeAnswerModel && wouldCallAnswer && freeModelDailyBudget - openRouterAttempts.started < 2) {
          pauseForDailyQuota = true;
          break;
        }
        // A saved retrieval can outlive a document version or a visibility grant.
        if (prior?.retrieval && wouldCallAnswer) {
          await verifyEvaluationEvidence(identity, collection, model, retrieval.results);
        }
        const answerPacingStart = providerPacingWaitMs;
        let answer: Awaited<ReturnType<typeof answerFromRetrieval>>;
        try {
          answer = await retry(() => answerFromRetrieval(identity, input, retrieval, undefined));
        } catch (error) {
          if (error instanceof DailyFreeQuotaPause) {
            pauseForDailyQuota = true;
            break;
          }
          throw error;
        }
        const answerPacingWait = providerPacingWaitMs - answerPacingStart;
        const { refused, expectedChunkCited, legacyCitationCheck, grounded } =
          scoreAnswer(answer.answer, answer.citations, expected, adversarial);
        const citations = answer.citations.map(({ id, documentId, chunkId }) => ({ id, documentId, chunkId }));
        // Check current authorization separately from relevance to the labeled source.
        await verifyEvaluationEvidence(identity, collection, model, answer.citations);
        const row: Row = { recall: hits / expected.length, ndcg: ideal ? dcg / ideal : 0, grounded,
          latency: Math.max(0, retrieval.latencyMs + answer.latencyMs - retrievalPacingWait - answerPacingWait), cost: answer.usage.some(usage => usage.cost === null) ? null :
            answer.usage.reduce((sum, usage) => sum + (usage.cost || 0), 0), citationsOwned: legacyCitationCheck,
          citedCount: citations.length, authorizedCitationCount: citations.length, answerPolicy: 'reviewed-claims-v4.1', crossTenantLeakage, adversarial };
        rows.push(row);
        await checkpoints.updateOne({ tenantId: identity.tenantId, checkpointId }, { $set: { tenantId: identity.tenantId, checkpointId,
          runId, model, config: options.label, questionId: question.id, status: 'complete', row,
          answerEvidence: { version: 1, policy: row.answerPolicy, model: answer.model, text: answer.answer, citations, refused, expectedChunkCited,
            ranked: retrieval.results.map(({ documentId, chunkId }) => ({ documentId, chunkId })) }, updatedAt: new Date() },
          $unset: { retrieval: '', retrievalPacingWaitMs: '' } }, { upsert: true });
        await delay(delayMs);
      }
      if (retrievalOnly) {
        const positive = retrievalRows.filter(row => !row.adversarial);
        const timings = retrievalRows.flatMap(row => row.latency === null ? [] : [row.latency]).sort((a,b) => a-b);
        const costs = retrievalRows.flatMap(row => row.cost === null ? [] : [row.cost]);
        const cost = costs.length === questions.length ? average(costs) : null;
        const config = { runId, phase: 'retrieval', embeddingModel: model, collection,
          ...options, topK: 10, candidates: 12, evaluatedQuestions: retrievalRows.length };
        const metrics = { queries: retrievalRows.length, positiveQueries: positive.length,
          recallAt10: average(positive.map(row => row.recall)), ndcgAt10: average(positive.map(row => row.ndcg)),
          crossTenantLeakageCount: retrievalRows.filter(row => row.crossTenantLeakage).length,
          measuredTimings: timings.length, measuredCosts: costs.length,
          p50Ms: timings.length === questions.length ? timings[Math.ceil(timings.length * .5)-1] : null,
          p95Ms: timings.length === questions.length ? timings[Math.ceil(timings.length * .95)-1] : null,
          costPerQuery: cost, monthlyCostAt1000Queries: cost === null ? null : cost*1000,
          monthlyCostAt10000Queries: cost === null ? null : cost*10000 };
        await database().collection('eval_runs').updateOne({ tenantId: identity.tenantId, 'config.runId': runId,
          'config.phase': 'retrieval', 'config.label': options.label, 'config.embeddingModel': model },
          { $set: { tenantId: identity.tenantId, timestamp: new Date(), config, metrics } }, { upsert: true });
        console.log(JSON.stringify({ config, metrics }));
        continue;
      }
      if (pauseForDailyQuota) break;
      const sorted = rows.map(row => row.latency).sort((a, b) => a - b);
      const metrics = { queries: rows.length, ...summarizeAnswerScores(rows),
        p50Ms: sorted[Math.ceil(sorted.length * .5) - 1],
        p95Ms: sorted[Math.ceil(sorted.length * .95) - 1], costPerQuery: rows.some(row => row.cost === null) ? null : average(rows.map(row => row.cost!)),
        indexFreshnessMs: corpus.map(doc => doc.indexedAt ? new Date(doc.indexedAt).getTime() - new Date(doc.createdAt).getTime() : null),
        crossTenantLeakageCount: rows.filter(row => row.crossTenantLeakage).length,
        updatePropagationMs, deletePropagationMs,
        monthlyCostAt1000Queries: rows.some(row => row.cost === null) ? null : average(rows.map(row => row.cost!))! * 1000,
        monthlyCostAt10000Queries: rows.some(row => row.cost === null) ? null : average(rows.map(row => row.cost!))! * 10000 };
      const policies = [...new Set(rows.map(row => row.answerPolicy ?? 'inline-v1'))];
      const byAnswerPolicy = Object.fromEntries(policies.map(policy => {
        const group = rows.filter(row => (row.answerPolicy ?? 'inline-v1') === policy);
        return [policy, { queries: group.length, ...summarizeAnswerScores(group) }];
      }));
      const config = { runId, answerPolicies: policies, label: options.label, mode: options.mode, rerank: options.rerank, rerankModel: options.rerankModel,
        embeddingModel: model, collection, topK: 10, candidates: 12, datasetSize: allQuestions.length, evaluatedQuestions: rows.length };
      await database().collection('eval_runs').updateOne({ tenantId: identity.tenantId, 'config.runId': runId, 'config.label': options.label,
        'config.embeddingModel': model, 'config.phase': { $exists: false } }, { $set: { tenantId: identity.tenantId, timestamp: new Date(), config, metrics: { ...metrics, byAnswerPolicy } } }, { upsert: true });
      console.log(JSON.stringify({ config, metrics }));
    }
    if (pauseForDailyQuota) break;
  }

  if (pauseForDailyQuota) {
    const completed = await database().collection('eval_checkpoints').countDocuments({ tenantId: identity.tenantId, runId, status: 'complete', questionId: { $exists: true } });
    console.log(JSON.stringify({ status: 'paused-at-free-model-daily-quota', runId, completedQuestionConfigurations: completed,
      resumeWithSameRunId: true, providerCallsStartedToday: openRouterAttempts.started }));
  } else if (!retrievalOnly) {
   if (deletePropagationMs === null) {
    const foreignDoc = await documents().findOne({ tenantId: foreignIdentity.tenantId, collectionId: collection,
      embeddingModel: 'voyage-4', status: 'indexed', 'source.url': 'https://docs.nitrostack.ai/docs/cloud/settings' });
    if (!foreignDoc) throw new Error('A real indexed Settings document is required for the delete propagation measurement.');
    const deletedChunks = await chunks().find({ tenantId: foreignIdentity.tenantId, collectionId: collection,
      documentId: foreignDoc._id, version: foreignDoc.version, embeddingModel: 'voyage-4' }, { projection: { embedding: 1 } }).toArray();
    if (!deletedChunks.length) throw new Error('The isolated Settings document has no indexed chunks to verify deletion.');
    const deleteStarted = Date.now();
    await deleteDocument(foreignIdentity, foreignDoc._id);
    for (let attempt = 0; attempt < 45; attempt++) {
    const filter = { tenantId: foreignIdentity.tenantId, collectionId: collection, version: foreignDoc.version,
      visibility: { $in: ['tenant', 'admin'] } };
    const vector = await chunks().aggregate([{ $vectorSearch: { index: vectorIndex, path: 'embedding', queryVector: deletedChunks[0].embedding,
      filter, exact: true, limit: deletedChunks.length } }, { $count: 'count' }]).next();
    const lexical = await chunks().aggregate([{ $searchMeta: { index: lexicalIndex, count: { type: 'total' }, compound: { filter: [
      { equals: { path: 'tenantId', value: foreignIdentity.tenantId } }, { equals: { path: 'collectionId', value: collection } },
      { equals: { path: 'version', value: foreignDoc.version } }, { in: { path: 'visibility', value: ['tenant', 'admin'] } },
    ] } } }]).next();
      if (Number(vector?.count || 0) === 0 && Number(lexical?.count?.total || 0) === 0) {
        deletePropagationMs = Date.now() - deleteStarted;
        break;
      }
      if (attempt === 44) throw new Error('Atlas did not remove the isolated document from both search indexes.');
      await delay(1000);
    }
    if (deletePropagationMs === null) throw new Error('The Atlas delete propagation measurement did not complete.');
    await lifecycle.updateOne({ tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-delete` },
      { $set: { tenantId: identity.tenantId, checkpointId: `${runId}:lifecycle-delete`, runId, status: 'complete', durationMs: deletePropagationMs,
        updatedAt: new Date() } }, { upsert: true });
  }
  await database().collection('eval_runs').updateMany({ tenantId: identity.tenantId, 'config.runId': runId },
    { $set: { 'metrics.updatePropagationMs': updatePropagationMs, 'metrics.deletePropagationMs': deletePropagationMs } });
  if (deletePropagationMs === null) throw new Error('The Atlas delete propagation measurement did not complete.');
  }
} finally {
  process.env.EMBEDDING_MODEL = 'voyage-4';
  globalThis.fetch = nativeFetch;
  try {
    if (locked) await locks.deleteOne({ _id: lockId, owner });
  } finally { await closeDatabase(); }
}
