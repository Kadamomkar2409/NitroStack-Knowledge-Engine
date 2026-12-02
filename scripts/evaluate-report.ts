import { closeDatabase, database } from '../backend/core/db.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';
import { readWorkspaceCredentialHash } from '../mcp/windows-credential.ts';
import { authenticateKeyHash } from '../backend/core/db.ts';

loadMcpConfiguration({ loadTenantKey: false });
const identity = await authenticateKeyHash(await readWorkspaceCredentialHash(process.env.EVAL_CREDENTIAL_TARGET || 'KnowledgeEngine-MCP-STDIO'));
try {
  const runs = await database().collection('eval_runs').find({ tenantId: identity.tenantId }, {
    projection: { tenantId: 0 },
  }).sort({ timestamp: 1 }).toArray();
  const heading = '| Run | Timestamp | Embedding | Retrieval | Recall@10 | nDCG@10 | Grounded | p50 ms | p95 ms | Cost/query | $/1k queries | $/10k queries |\n|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|';
  const rows = runs.map(run => {
    const c = run.config || {}, m = run.metrics || {};
    const retrieval = c.rerank ? `hybrid + ${c.rerankModel}` : c.mode || 'unknown';
    const stamp = run.timestamp instanceof Date ? run.timestamp.toISOString() : String(run.timestamp || '');
    const value = (input: unknown, digits = 4) => typeof input === 'number' ? input.toFixed(digits) : '—';
    return `| ${String(c.runId || run._id)} | ${stamp} | ${String(c.embeddingModel || '—')} | ${retrieval}${c.phase === 'retrieval' ? ' (retrieval only)' : ''} | ${value(m.recallAt10)} | ${value(m.ndcgAt10)} | ${value(m.groundedAnswerAccuracy)} | ${value(m.p50Ms)} | ${value(m.p95Ms)} | ${value(m.costPerQuery, 8)} | ${value(m.monthlyCostAt1000Queries, 4)} | ${value(m.monthlyCostAt10000Queries, 4)} |`;
  });
  console.log([heading, ...rows].join('\n'));
} finally { await closeDatabase(); }
