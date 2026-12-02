import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import { EvaluationTable, type EvalRow } from '../app/evaluation-table.tsx';
import backend from '../backend/api/dispatch.ts';
import assert from 'node:assert/strict';
import { GET } from '../app/api/[...route]/route.ts';
import { authenticate, closeDatabase } from '../backend/core/db.ts';
import { loadMcpConfiguration } from '../mcp/config.ts';

type RouteContext = { params: Promise<{ route: string[] }> };
type Json = Record<string, unknown>;

loadMcpConfiguration();
const key = process.env.NITROSTACK_TENANT_API_KEY;
assert.ok(key, 'Workspace credential is not configured.');
const identity = await authenticate(`Bearer ${key}`);

async function get(path: string) {
  const [pathname, query] = path.split('?');
  const route = pathname.split('/').filter(Boolean);
  const request = new Request(`http://localhost/api/${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const response = await GET(request, { params: Promise.resolve({ route }) } satisfies RouteContext);
  assert.equal(response.status, 200, `Authorized frontend route ${pathname} must respond successfully.`);
  return await response.json() as Json;
}

try {
  const session = await get('session');
  assert.equal(session.tenantId, identity.tenantId);
  assert.equal(typeof session.admin, 'boolean');
  assert.ok(Array.isArray(session.models));

  const collectionData = await get('collections');
  assert.ok(Array.isArray(collectionData.collections));
  const documentData = await get('documents');
  assert.ok(Array.isArray(documentData.documents));
  const documents = documentData.documents as { _id?: unknown; status?: unknown }[];
  let statusChecked = false;
  // Refreshing a pending document can write its new index status.
  const document = documents.find(item => item.status === 'indexed' && typeof item._id === 'string' && /^[a-f0-9]{64}$/.test(item._id));
  if (document && typeof document._id === 'string') {
    const status = await get(`documents/${document._id}/status`);
    assert.equal(status.documentId, document._id);
    assert.ok(['pending', 'indexed', 'failed'].includes(String(status.status)));
    statusChecked = true;
  }

  const usage = await get('usage?days=30');
  assert.equal(usage.days, 30);
  assert.ok(Array.isArray(usage.usage));
  const evaluation = await get('eval/runs');
  assert.ok(Array.isArray(evaluation.runs));

  const endpoint = 'http://localhost/api/dispatch?__route=eval/runs';
  const denied = await backend.fetch(new Request(endpoint));
  assert.equal(denied.status, 401);
  const authorized = await backend.fetch(new Request(endpoint, { headers: { Authorization: `Bearer ${key}` } }));
  assert.equal(authorized.status, 200);
  assert.equal(authorized.headers.get('Cache-Control'), 'no-store');
  const { runs } = await authorized.json() as { runs: EvalRow[] };
  assert.deepEqual(runs, evaluation.runs, 'Standalone backend and frontend must return the same workspace report.');
  const html = load(renderToStaticMarkup(createElement(EvaluationTable, { runs })));
  const rows = html('tbody tr');
  assert.equal(rows.length, runs.length);
  runs.forEach((run, index) => {
    const cells = rows.eq(index).find('td');
    assert.equal(cells.eq(1).text(), run.config.embeddingModel ?? '—');
    assert.equal(cells.eq(3).text(), String(run.metrics.queries ?? run.metrics.questions ?? '—'));
    assert.equal(cells.eq(9).text(), run.metrics.costPerQuery?.toFixed(8) ?? '—');
    if (run.config.smoke) assert.ok(cells.eq(0).text().includes('Smoke test'));
  });

  console.log(JSON.stringify({
    result: 'pass',
    authorizedSession: true,
    collections: (collectionData.collections as unknown[]).length,
    documents: documents.length,
    statusChecked,
    usageGroups: (usage.usage as unknown[]).length,
    savedEvaluationRuns: (evaluation.runs as unknown[]).length,
    providerHealthRouteChecked: false,
  }));
} finally {
  await closeDatabase();
}
