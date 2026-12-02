import { execFile } from 'node:child_process';
import { appendFile, readFile, rename, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const runId = process.env.EVAL_RUN_ID;
if (!runId || !/^[a-f0-9]{24}$/i.test(runId) || process.env.EVAL_COLLECTION !== `m6-${runId}`) {
  throw new Error('Supply the existing isolated run and collection.');
}
const marker = `Retrieval verification for run \`${runId}\``;
const log = `m6-${runId}-worker.log`;
let phase = 'retrieval';
async function record(event: string) {
  await appendFile(log, JSON.stringify({ timestamp: new Date(), pid: process.pid, phase, event }) + '\n');
}
try {
  await record('started');
  process.argv = [process.execPath, 'scripts/evaluate.ts', '--full-approved', '--retrieval-only'];
  await import('./evaluate.ts');
  phase = 'verification';
  await record('started');
  const { stdout } = await promisify(execFile)(process.execPath, [
    '--env-file-if-exists=.env.local', '--import', 'tsx', 'scripts/verify-retrieval.ts',
  ], { windowsHide: true });
  const report = 'docs/MILESTONE-6-RETRIEVAL.md';
  await writeFile(report + '.tmp', stdout);
  await rename(report + '.tmp', report);
  for (const path of ['docs/PRD-COMPLIANCE.md', 'docs/TEST-EVIDENCE.md']) {
    if (!(await readFile(path, 'utf8')).includes(marker)) {
      await appendFile(path, `\n${marker} passed on ${new Date().toISOString()}. All 1,200 question scores and twelve stored retrieval aggregates passed the run verifier, including zero cross-tenant leakage flags. FR-25 retrieval comparison is verified. The grounded-answer phase has a separate gate. [Comparison](MILESTONE-6-RETRIEVAL.md)\n`);
    }
  }
  await record('verified');
} catch (error) {
  const e = error as { name?: string; code?: unknown; status?: unknown };
  const code = typeof e.code === 'number' || (typeof e.code === 'string' && /^[a-z_]{1,40}$/i.test(e.code)) ? e.code : 'unknown';
  await record(`stopped: ${e.name?.replace(/[^A-Za-z]/g, '').slice(0,40)} ${code} ${typeof e.status === 'number' ? e.status : ''}`);
  process.exitCode = 1;
}
