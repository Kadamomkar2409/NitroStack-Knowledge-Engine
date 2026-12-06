import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { AppError, authenticateKeyHash, closeDatabase, database } from '../backend/core/db.ts';
import { answerFromRetrieval, searchInput } from '../backend/core/retrieval.ts';
import { matchesSource, namedSource } from '../backend/core/answer-evidence.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { verifyEvaluationEvidence } from './evaluation-evidence.ts';

const baseline = 'ca5f4ad2677245b6abb2ee8e';
const collection = 'm6-' + baseline;
const policy = 'reviewed-claims-v4.1';
const predecessor = baseline + '-reviewed-claims-v4';
const runId = baseline + '-' + policy;
const mode = process.argv[2];
const selectedRun = mode === '--selected';
const target = { embeddingModel: 'voyage-4-lite', config: 'Hybrid + rerank-3-lite' };
assert.ok(mode === '--validate' || mode === '--continue' || selectedRun);
assert.deepEqual(process.argv.slice(3), selectedRun ? [target.embeddingModel, target.config] : [],
  'Supply the approved embedding model and configuration exactly.');
const model = process.env.LLM_MODEL;
assert.ok(model && model.endsWith(':free'), 'A configured free answer model is required.');
const inputs = ['backend/core', 'eval/milestone-6-questions.json', 'scripts/evaluation-evidence.ts', 'scripts/evaluate-reviewed-answers.ts'];
assert.equal(execFileSync('git', ['status', '--porcelain', '--', ...inputs], { encoding: 'utf8' }).trim(), '', 'Commit validation inputs before execution.');
const inputTree = execFileSync('git', ['ls-tree', 'HEAD', '--', ...inputs], { encoding: 'utf8' });
const sourceRevision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const labels: { id: string; query: string; expectedWorkspace?: string }[] = JSON.parse(await readFile(
  new URL('../eval/milestone-6-questions.json', import.meta.url), 'utf8'));
const models = ['voyage-4-lite', 'voyage-4', 'voyage-4-large'];
const configs = ['Vector', 'Hybrid', 'Hybrid + rerank-3-lite', 'Hybrid + rerank-3'];
// Fixed before generation: each configuration, five question families, a missing
// source, an answerable organization question, and the known default-port trap.
const validation = ['cross-tenant-15','exact-21','semantic-14','multilingual-02',
  'paraphrase-19','cross-tenant-03','exact-03','cross-tenant-11',
  'semantic-10','multilingual-07','paraphrase-13','exact-13'];
const threshold = Number(process.env.CONFIDENCE_THRESHOLD || 0.55);
assert.ok(Number.isFinite(threshold) && threshold >= 0 && threshold <= 1);
const native = globalThis.fetch;
const db = database();
const rows = db.collection('eval_checkpoints');
const locks = db.collection<{ _id: string; owner: string; checkpointId: string; tenantId: string; runId: string; startedAt: Date }>('eval_checkpoints');
const lockId = 'evaluation-worker:' + collection + '-a:' + runId;
const owner = randomUUID();
let locked = false;
try {
  const identity = await authenticateKeyHash(await readWorkspaceCredentialHash('KnowledgeEngine-MCP-STDIO-Test-' + baseline + '-a'));
  assert.equal(identity.tenantId, collection + '-a');
  const scope = { tenantId: identity.tenantId, runId };
  const manifest = { ...scope, checkpointId: runId + ':manifest' };
  await locks.insertOne({ ...scope, _id: lockId, checkpointId: lockId, owner, startedAt: new Date() });
  locked = true;
  const run = await rows.findOne(manifest);
  assert.ok(run && run.model === model && run.threshold === threshold && run.policy === policy);
  assert.equal(run.sourceRevision, execFileSync('git', ['rev-parse', '2694ee9'], {encoding:'utf8'}).trim());
  assert.equal(run.inputTree, execFileSync('git', ['ls-tree', run.sourceRevision, '--', ...inputs], {encoding:'utf8'}));
  execFileSync('git', ['diff', '--exit-code', run.sourceRevision, 'HEAD', '--', ...inputs.slice(0,-1)]);
  assert.deepEqual(run.validation, validation);
  if (selectedRun) {
    assert.equal(run.validationStatus, 'passed');
    assert.equal(labels.length, 100);
    assert.equal(new Set(labels.map(q => q.id)).size, labels.length);
    if (run.selectedRun) {
      assert.deepEqual(run.selectedRun.target, target);
      assert.equal(run.selectedRun.inputTree, inputTree);
    } else {
      await rows.updateOne(manifest, { $set: { selectedRun: { target, sourceRevision, inputTree, startedAt: new Date() } } });
    }
  }
  if (run.validationStatus === 'failed') throw new AppError(409, 'validation_failed', 'Version held after independent validation.');
  if (mode === '--continue' && (run.validationStatus !== 'passed' || run.fullRunApproved !== true)) {
    throw new AppError(409, 'validation_pending', 'Independent validation and explicit full-run approval are required.');
  }
  const priorManifest = mode === '--validate' && await rows.findOne({ tenantId: identity.tenantId,
    runId: predecessor, checkpointId: predecessor + ':manifest' });
  if (priorManifest) {
    assert.equal(priorManifest.sourceRevision, 'c3d662935927e2597d4b581b4d56cd40f5afdef6');
    assert.equal(priorManifest.model, model);
    assert.equal(priorManifest.threshold, threshold);
    assert.deepEqual(priorManifest.validation, validation);
    execFileSync('git', ['diff', '--exit-code', priorManifest.sourceRevision, 'HEAD', '--',
      'eval/milestone-6-questions.json', 'backend/core/answer-language.ts']);
  }
  const key = await native('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + process.env.OPENROUTER_API_KEY },
    redirect: 'error', signal: AbortSignal.timeout(12000) });
  assert.ok(key.ok);
  const metadata = (await key.json()).data;
  const budget = metadata.free_model_daily_requests?.remaining;
  assert.ok(metadata.is_free_tier === true && Number.isSafeInteger(budget) && budget >= 0);
  let attempts = 0, nextSend = 0, waitMs = 0;
  let responses: string[] = [];
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(JSON.parse(String(init?.body)).model, model);
    if (attempts >= budget) throw new AppError(429, 'free_quota_pause', 'Free allowance reached.');
    const wait = Math.max(0, nextSend - performance.now());
    await delay(wait);
    waitMs += wait;
    attempts++;
    nextSend = performance.now() + 3200;
    const res = await native(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(60000) });
    if (res.status === 429) throw new AppError(429, 'free_quota_pause', 'Provider quota or rate limit reached.');
    if (res.ok) responses.push((await res.clone().json()).choices?.[0]?.message?.content ?? '');
    return res;
  };
  let stop = 'cached evidence exhausted';
  outer: for (const [mi, embeddingModel] of models.entries()) for (const [ci, config] of configs.entries()) {
    if (selectedRun && (embeddingModel !== target.embeddingModel || config !== target.config)) continue;
    const selected = mode === '--validate' ? labels.filter(q => q.id === validation[mi * configs.length + ci]) : labels;
    for (const q of selected) {
      const checkpointId = [runId, embeddingModel, config, q.id].join(':');
      if (await rows.findOne({ ...scope, checkpointId }, { projection: { _id: 1 } })) continue;
      const original = await rows.findOne({ tenantId: identity.tenantId, runId: baseline, model: embeddingModel,
        config, questionId: q.id }, { projection: { retrieval: 1, retrievalScore: 1 } });
      assert.ok(original?.retrievalScore, 'Missing baseline score.');
      if (!original.retrieval) {
        assert.equal(mode, '--continue', 'Validation evidence missing.');
        continue;
      }
      const data = original.retrieval as Parameters<typeof answerFromRetrieval>[2];
      await verifyEvaluationEvidence(identity, collection, embeddingModel, data.results);
      const source = namedSource(q.query);
      const possible = data.results.filter(p => !source || matchesSource(source, p.source)).slice(0,10)
        .some(p => p.confidence !== null && p.confidence >= threshold);
      const inputCheckpointId = [baseline,embeddingModel,config,q.id].join(':');
      // V4.1 changed only the envelope parser and explicit named-topic filtering.
      // Skip replay when any current passage would have been removed by the filter.
      const prior = possible && priorManifest && (!source || data.results.every(p => matchesSource(source, p.source)))
        ? await rows.findOne({ tenantId: identity.tenantId, runId: predecessor, inputCheckpointId, model,
          questionId: q.id, embeddingModel, config, validationCase: true }) : null;
      const outputs = prior?.providerOutputs;
      const saved = prior && Array.isArray(outputs) && typeof outputs[0] === 'string' ? {
        draft: outputs[0], previous: prior.answer && typeof outputs[1] === 'string'
          ? { verdict: outputs[1], answer: prior.answer } : undefined,
      } : undefined;
      if (possible && budget - attempts < (saved ? 1 : 2)) {
        stop = 'free quota pause';
        if (selectedRun) continue; // Complete any remaining zero-inference cases.
        break outer;
      }
      responses = [];
      const priorCalls = attempts, priorWait = waitMs, priorUsage = data.usage.length, start = performance.now();
      const answer = await answerFromRetrieval(identity, searchInput({ query: q.query, collection, topK: 10 }), data, model, saved);
      const wallMs = performance.now() - start, answerMs = wallMs - (waitMs - priorWait);
      await verifyEvaluationEvidence(identity, collection, embeddingModel, answer.citations);
      const usage = data.usage.slice(priorUsage);
      const answerCost = usage.some(u => u.cost === null) ? null : usage.reduce((n,u) => n + u.cost!, 0);
      const citations = answer.citations.map(({ id, documentId, chunkId }) => ({ id, documentId, chunkId }));
      await rows.insertOne({ ...scope, checkpointId, questionId: q.id, embeddingModel, config, policy, model,
        timestamp: new Date(), validationCase: validation[mi * configs.length + ci] === q.id,
        answer: answer.answer, citations, authorizedCount: citations.length, providerOutputs: saved ? [saved.draft, ...(responses.length ? responses : saved.previous ? [saved.previous.verdict] : [])] : responses,
        draftCheckpointId: saved ? prior?.checkpointId : null,
        expectedForeignSource: q.expectedWorkspace === 'b', inputCheckpointId: [baseline,embeddingModel,config,q.id].join(':'),
        attempts: attempts - priorCalls, wallMs, answerMs, answerCost, retrievalMs: original.retrievalScore.latency,
        retrievalCost: original.retrievalScore.cost, usage });
      console.log(JSON.stringify({ questionId: q.id, embeddingModel, config, answered: answer.answer !== null,
        references: citations.length, calls: attempts - priorCalls }));
    }
  }
  if (mode === '--validate' && stop !== 'free quota pause') stop = 'awaiting independent validation';
  const completed = await rows.countDocuments({ ...scope, ...(selectedRun ? target : {}), questionId: { $exists: true } });
  if (selectedRun && completed === labels.length) stop = 'awaiting independent grading';
  const prefix = selectedRun ? 'selectedRun.' : '';
  await rows.updateOne(manifest, { $set: { [prefix+'lastStop']: stop, [prefix+'lastChecked']: new Date(), [prefix+'completed']: completed } });
  console.log(JSON.stringify({ runId, stop, attempts, completed }));
} catch (error) {
  if (error instanceof AppError && error.code === 'free_quota_pause') console.log('Paused at provider limit. Completed rows are saved.');
  else { console.error('Stopped:', error instanceof AppError ? error.code : error instanceof Error ? error.name : 'error'); process.exitCode = 1; }
} finally {
  globalThis.fetch = native;
  if (locked) await locks.deleteOne({ _id: lockId, owner });
  await closeDatabase();
}
