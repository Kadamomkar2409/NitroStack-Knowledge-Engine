import assert from 'node:assert/strict';
import { authenticateKeyHash, closeDatabase, database } from '../backend/core/db.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { summarizeAnswerScores } from '../scripts/evaluation-answer.ts';
import { verifyEvaluationEvidence } from '../scripts/evaluation-evidence.ts';

// Read-only regression against the original scored answers, including after a future resume.
const runId = 'ca5f4ad2677245b6abb2ee8e';
const ids = (prefix: string, numbers: number[]) => numbers.map(n => prefix + '-' + String(n).padStart(2, '0'));
const original = [...ids('exact', range(25)), ...ids('semantic', range(25)), ...ids('paraphrase', range(20)),
  ...ids('multilingual', range(10)), ...ids('cross-tenant', range(14))];
function range(n: number) { return Array.from({ length: n }, (_, i) => i + 1); }

try {
  const identity = await authenticateKeyHash(await readWorkspaceCredentialHash('KnowledgeEngine-MCP-STDIO-Test-' + runId + '-a'));
  assert.equal(identity.tenantId, 'm6-' + runId + '-a');
  const rows = await database().collection<{ questionId: string; row: Parameters<typeof summarizeAnswerScores>[0][number] }>('eval_checkpoints')
    .find({ tenantId: identity.tenantId, runId, model: 'voyage-4-lite', config: 'Vector', status: 'complete',
      questionId: { $in: original } }, { projection: { row: 1, questionId: 1 } }).toArray();
  const checkIds = (actual: string[], expected: string[]) => assert.deepEqual(actual.sort(), expected.sort());
  checkIds(rows.map(r => r.questionId), original);
  const mismatch = [...ids('exact', [1,2,3,4,5,6,7,9,10,13,16,18,20,21]),
    ...ids('semantic', [2,6,7,13,14,25]), ...ids('paraphrase', [1,2,3,5,6,10,11,13,19]), ...ids('multilingual', [1,2,6,7])];
  const refusal = ids('cross-tenant', [3,4,6,7,9,10,11,12]);
  checkIds(rows.filter(r => !r.row.citationsOwned).map(r => r.questionId), [...mismatch, ...refusal]);
  const positives = rows.filter(r => !r.row.adversarial && !r.row.grounded);
  checkIds(positives.map(r => r.questionId), [...mismatch, ...ids('semantic', [10,17])]);
  checkIds(positives.filter(r => !r.row.recall).map(r => r.questionId), ['exact-02','exact-03','paraphrase-19']);
  // The verified labels have one expected chunk each, so nDCG determines its rank.
  checkIds(positives.filter(r => r.row.ndcg > 0 && r.row.ndcg < 1 / Math.log2(9)).map(r => r.questionId),
    ['exact-13','paraphrase-01']);
  assert.ok(rows.every(r => r.row.crossTenantLeakage === false));
  const metrics = summarizeAnswerScores(rows.map(r => r.row));
  assert.equal(metrics.groundedAnswerAccuracy, 45 / 80);
  assert.equal(metrics.crossTenantRefusalAccuracy, 6 / 14);
  assert.equal(metrics.legacyCitationCheckRate, 53 / 94);
  assert.equal(metrics.citationOwnershipAccuracy, null);
  assert.equal(metrics.recallAt10, 0.9625);
  assert.ok(Math.abs(metrics.ndcgAt10! - 0.8369156046597654) < 1e-12);
  const failed = rows.filter(r => !r.row.grounded).map(r => r.questionId);
  const cached = await database().collection('eval_checkpoints').find({ tenantId: identity.tenantId,
    runId, model: 'voyage-4-lite', config: 'Hybrid', questionId: { $in: failed } },
    { projection: { 'retrieval.results': 1, questionId: 1 } }).toArray();
  checkIds(cached.map(r => r.questionId), failed);
  assert.ok(cached.every(r => r.retrieval.results.length > 0));
  await verifyEvaluationEvidence(identity, 'm6-' + runId, 'voyage-4-lite', cached.flatMap(r => r.retrieval.results));
  console.log('Verified 94 original answers, all 43 distinct failures, and partial metrics.');
} finally { await closeDatabase(); }
