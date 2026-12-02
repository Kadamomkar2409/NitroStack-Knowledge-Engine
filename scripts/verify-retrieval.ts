import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { authenticateKeyHash, closeDatabase, database } from '../backend/core/db.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';

const { EVAL_RUN_ID: runId, EVAL_CREDENTIAL_TARGET: target, EVAL_COLLECTION: collection } = process.env;
assert.ok(runId && target && collection, 'Set the three resume variables before verification.');
const labels: { id: string; expectedWorkspace?: string }[] =
  JSON.parse(await readFile(new URL('../eval/milestone-6-questions.json', import.meta.url), 'utf8'));
assert.equal(new Set(labels.map(label => label.id)).size, 100);
const avg = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
function close(actual: unknown, expected: number) {
  assert.ok(typeof actual === 'number' && Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)),
    'Stored aggregate differs from the question checkpoints.');
}
try {
  const { tenantId } = await authenticateKeyHash(await readWorkspaceCredentialHash(target));
  const runs = await database().collection('eval_runs').find({tenantId, 'config.runId': runId, 'config.phase': 'retrieval'}).toArray();
  const lines = ['# Retrieval comparison', '', 'Run `' + runId + '`. Each row covers 100 question checkpoints.',
    '', '| Model | Retrieval | Recall@10 | nDCG@10 | p50 ms | p95 ms | Estimated USD/query | Estimated USD/10k |',
    '|---|---|---:|---:|---:|---:|---:|---:|'];
  assert.equal(runs.length, 12, 'The retrieval comparison requires twelve completed configurations.');
  for (const model of ['voyage-4-lite', 'voyage-4', 'voyage-4-large']) {
    for (const config of ['Vector', 'Hybrid', 'Hybrid + rerank-3-lite', 'Hybrid + rerank-3']) {
      const run = runs.find(r => r.config.embeddingModel === model && r.config.label === config);
      assert.ok(run && run.config.collection === collection && run.timestamp instanceof Date);
      const rows = await database().collection('eval_checkpoints').find({tenantId, runId, model, config},
        {projection:{questionId:1,retrievalScore:1}}).toArray();
      assert.equal(rows.length, labels.length);
      const byId = new Map(rows.map(r => [r.questionId, r.retrievalScore]));
      const scores = labels.map(label => {
        const score = byId.get(label.id);
        assert.ok(score);
        assert.equal(score.adversarial, label.expectedWorkspace === 'b');
        assert.equal(score.crossTenantLeakage, false);
        for (const n of [score.latency,score.cost,score.recall,score.ndcg]) assert.ok(Number.isFinite(n) && n >= 0);
        assert.ok(score.recall <= 1 && score.ndcg <= 1);
        return score;
      });
      const positives = scores.filter(s => !s.adversarial);
      const timings = scores.map(s => s.latency).sort((a,b) => a-b);
      const cost = avg(scores.map(s => s.cost));
      const m = run.metrics;
      close(m.queries,100); close(m.positiveQueries,positives.length); close(m.crossTenantLeakageCount,0);
      close(m.measuredTimings,100); close(m.measuredCosts,100);
      close(m.recallAt10,avg(positives.map(s => s.recall))); close(m.ndcgAt10,avg(positives.map(s => s.ndcg)));
      close(m.p50Ms,timings[49]); close(m.p95Ms,timings[94]); close(m.costPerQuery,cost);
      close(m.monthlyCostAt1000Queries,cost*1000); close(m.monthlyCostAt10000Queries,cost*10000);
      lines.push('| '+[model,config,m.recallAt10.toFixed(4),m.ndcgAt10.toFixed(4),m.p50Ms,m.p95Ms,cost.toFixed(8),(cost*10000).toFixed(4)].join(' | ')+' |');
    }
  }
  console.log(lines.join('\n'));
} finally { await closeDatabase(); }
