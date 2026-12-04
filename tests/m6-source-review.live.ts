import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { matchesSource, namedSource, parseSupportedAnswer } from '../backend/core/answer-evidence.ts';
import type { AnswerPassage } from '../backend/core/answer-evidence.ts';

// Offline replay. Decrypt only this review's files under the Windows account that created them.
const folder = join(process.env.LOCALAPPDATA!, 'NitroStack', 'Milestone6Review');
const review = 'af086177-04f3-44d4-ade4-912f80518bda';
const decrypt = [
  "$ErrorActionPreference='Stop'", 'Add-Type -AssemblyName System.Security',
  "$bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:M6_REVIEW_FILE),$null,'CurrentUser')",
  '[Console]::OpenStandardOutput().Write($bytes,0,$bytes.Length)',
].join(';');
function readEvidence(id: string) {
  const bytes = execFileSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',decrypt], {
    windowsHide: true, env: { NODE_ENV: 'test', SystemRoot: process.env.SystemRoot, M6_REVIEW_FILE: join(folder, review + '-' + id + '.dpapi') },
  });
  try { return JSON.parse(bytes.toString('utf8')); } finally { bytes.fill(0); }
}

for (const id of ['exact-03', 'exact-21', 'cross-tenant-03', 'cross-tenant-11']) {
  const record = readEvidence(id);
  const { evidence, question } = JSON.parse(record.request[1].content) as { evidence: AnswerPassage[]; question: string };
  const parsed = parseSupportedAnswer(record.raw, evidence);
  assert.ok(parsed && parsed.text === record.answer);
  assert.ok(parsed.ids.length === record.citations.length);
  assert.ok(parseSupportedAnswer(record.raw, evidence.filter(p => p.id !== parsed.ids[0])) === null);
  if (id === 'cross-tenant-11') {
    assert.equal(namedSource(question), 'settings');
    assert.ok(evidence.every(p => !matchesSource('settings', { title: p.title })));
  } else assert.equal(namedSource(question), null);
}
const final = readEvidence('cross-tenant-11-final');
assert.ok(final.providerCalls === 0 && final.answer === null && final.citations.length === 0);
assert.ok(final.passages.every((p: { source: { title: string; url?: string } }) => !matchesSource(final.requestedSource, p.source)));
console.log('Verified four encrypted provider responses and the final source-bound refusal.');
