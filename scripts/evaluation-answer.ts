type Reference = { documentId: string; chunkId: string };

type ScoredRow = { adversarial: boolean; recall: number; ndcg: number; grounded: number;
  citationsOwned: boolean; citedCount?: number; authorizedCitationCount?: number; crossTenantLeakage: boolean };

export function summarizeAnswerScores(rows: ScoredRow[]) {
  const positive = rows.filter(r => !r.adversarial);
  const negative = rows.filter(r => r.adversarial);
  const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const cited = rows.reduce((sum, row) => sum + (row.citedCount ?? 0), 0);
  const verified = rows.every(row => row.authorizedCitationCount !== undefined && row.citedCount !== undefined);
  return {
    recallAt10: mean(positive.map(r => r.recall)), ndcgAt10: mean(positive.map(r => r.ndcg)),
    groundedAnswerAccuracy: mean(positive.map(r => r.grounded)),
    crossTenantRefusalAccuracy: mean(negative.map(r => Number(r.citationsOwned && !r.crossTenantLeakage))),
    legacyCitationCheckRate: mean(rows.map(r => Number(r.citationsOwned))),
    citationOwnershipAccuracy: verified && cited > 0
      ? rows.reduce((sum, row) => sum + row.authorizedCitationCount!, 0) / cited : null,
  };
}

// This is a label-based proxy. Proving semantic support requires reading the answer and evidence.
export function scoreAnswer(answer: string | null, citations: Reference[], expected: Reference[], adversarial: boolean) {
  const refused = answer === null && citations.length === 0;
  const expectedDocumentOnly = citations.every(c => expected.some(e => e.documentId === c.documentId));
  const expectedChunkCited = citations.some(c => expected.some(e => e.documentId === c.documentId && e.chunkId === c.chunkId));
  const legacyCitationCheck = adversarial ? refused : expectedDocumentOnly;
  return { refused, expectedChunkCited, legacyCitationCheck,
    grounded: Number(adversarial ? refused : answer !== null && expectedDocumentOnly && expectedChunkCited) };
}
