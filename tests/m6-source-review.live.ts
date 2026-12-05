import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { claimsWithEvidenceForScope, matchesSource, namedSource, parseSupportedAnswer, reviewedAnswer } from '../backend/core/answer-evidence.ts';
import type { AnswerPassage } from '../backend/core/answer-evidence.ts';

// Offline replay. Decrypt only this review's files under the Windows account that created them.
const folder = join(process.env.LOCALAPPDATA!, 'NitroStack', 'Milestone6Review');
const review = 'af086177-04f3-44d4-ade4-912f80518bda';
const decrypt = [
  "$ErrorActionPreference='Stop'", 'Add-Type -AssemblyName System.Security',
  "$bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:M6_REVIEW_FILE),$null,'CurrentUser')",
  '[Console]::OpenStandardOutput().Write($bytes,0,$bytes.Length)',
].join(';');
function readEvidence(id: string, batch = review) {
  const bytes = execFileSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',decrypt], {
    windowsHide: true, env: { NODE_ENV: 'test', SystemRoot: process.env.SystemRoot, M6_REVIEW_FILE: join(folder, batch + '-' + id + '.dpapi') },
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
  if (id === 'exact-21' || id === 'cross-tenant-03') {
    const kept = claimsWithEvidenceForScope(question, parsed.claims, evidence);
    if (id === 'exact-21') assert.equal(kept.length, 0);
    else {
      assert.equal(kept.length, 1);
      assert.ok(kept[0].text.includes('NitroStudio') && !/JWT|OAuth/i.test(kept[0].text));
    }
  }
  if (id === 'cross-tenant-11') {
    assert.equal(namedSource(question), 'settings');
    assert.ok(evidence.every(p => !matchesSource('settings', { title: p.title })));
  } else assert.equal(namedSource(question), null);
}
const final = readEvidence('cross-tenant-11-final');
assert.ok(final.providerCalls === 0 && final.answer === null && final.citations.length === 0);
assert.ok(final.passages.every((p: { source: { title: string; url?: string } }) => !matchesSource(final.requestedSource, p.source)));
console.log('Verified four encrypted provider responses and the final source-bound refusal.');

// The initial semantic reviewer approved both mistakes. Even that real verdict
// must not authorize a default inferred from an example or an application guard.
for (const id of ['exact-21', 'cross-tenant-03', 'exact-03']) {
  const record = readEvidence(id, 'd692eabd-7365-4b1c-b397-f73ab5acd29b');
  const { question, evidence } = JSON.parse(record.log[0].messages[1].content);
  const draft = parseSupportedAnswer(record.log[0].raw, evidence);
  assert.ok(draft && reviewedAnswer(record.log[1].raw, draft.claims));
  const kept = claimsWithEvidenceForScope(question, draft.claims, evidence);
  if (id === 'exact-21') assert.equal(kept.length, 0);
  if (id === 'cross-tenant-03') {
    assert.ok(kept.length > 0 && kept.length < draft.claims.length);
    assert.ok(kept.every(c => !/JWT|OAuth/i.test(c.text)));
  }
  if (id === 'exact-03') assert.equal(kept.length, draft.claims.length);
}

// Assert externally visible outcomes from the bounded regression, including
// the exact returned citations rather than the reviewer's verdict alone.
for (const id of ['exact-21', 'cross-tenant-03', 'exact-03', 'cross-tenant-11']) {
  const batch = id === 'cross-tenant-03' ? '0d5cdc4a-1bee-4463-a56b-5b0e41f77b52' : '4ec38d0d-56a2-448b-9fab-109a75c2b79c';
  const record = readEvidence(id, batch);
  if (id === 'cross-tenant-11') {
    assert.ok(record.log.length === 0 && record.answer === null && record.citations.length === 0);
    continue;
  }
  const { question, evidence } = JSON.parse(record.log[0].messages[1].content);
  const draft = parseSupportedAnswer(record.log[0].raw, evidence);
  const eligible = draft ? claimsWithEvidenceForScope(question, draft.claims, evidence) : [];
  if (id === 'exact-21') {
    assert.ok(!eligible.length && record.answer === null && record.citations.length === 0);
    continue;
  }
  const verdict = reviewedAnswer(record.log[1].raw, eligible);
  assert.ok(verdict && verdict.text === record.answer);
  assert.deepEqual(verdict.ids, record.citations.map((c: { id: number }) => c.id));
  if (id === 'cross-tenant-03') {
    assert.equal(record.citations.length, 1);
    assert.ok(record.answer.includes('NitroStudio') && !/JWT|OAuth|guards/i.test(record.answer));
  } else assert.equal(record.citations.length, 2);
}
