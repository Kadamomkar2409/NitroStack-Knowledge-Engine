export type AnswerPassage = { id: number; text: string; title: string; section: string };
type Claim = { text: string; support: { id: number; quote: string }[] };

// For explicit references such as "the Settings document", constrain evidence to
// the named document. A matching term inside a different document is insufficient.
export function namedSource(query: string) {
  const topic = query.match(/^(?:Which|What)\s+([\p{Lu}][\p{L}\p{N}-]*(?:\s+[\p{Lu}][\p{L}\p{N}-]*){0,3})\s+(?:topic|section|page)\b/u);
  if (topic) return topic[1];
  const match = query.match(/\bthe\s+(?:"([^"]+)"|“([^”]+)”|([\p{L}\p{N}-]+(?:\s+[\p{L}\p{N}-]+){0,3}))\s+(?:document|guide|manual|page)\b/iu);
  const name = match && (match[1] ?? match[2] ?? match[3]).trim();
  return name && !/^(?:current|same|linked|provided|retrieved|original|first|last|previous|other|relevant|attached|referenced|source)$/i.test(name)
    ? name : null;
}

export function matchesSource(name: string, source: { title: string; url?: string; path?: string }) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const names = [source.title, ...(source.title || '').split(/\s+[|–—]\s+/)];
  const filename = (source.path || source.url?.split(/[?#]/)[0])?.split(/[\\/]/).filter(Boolean).at(-1);
  if (filename) names.push(filename.replace(/\.(?:md|txt|pdf|html?)$/i, ''));
  return names.some(value => normalize(value || '') === normalize(name));
}

export function sourceQuote(text: string, quote: string) {
  if (!quote.trim()) return null;
  if (text.includes(quote)) return quote;
  // Work within a prose paragraph. Preserve paragraph and code boundaries,
  // all non-whitespace characters, and the original text used for review.
  const target = quote.trim().replace(/\)(?=\p{Lu})/gu, ') ');
  if (/\n\s*\n/.test(quote) || text.includes('```') || text.includes('~~~')) return null;
  const words = target.split(/\s+/u);
  const parts = words.map((word, i) => {
    const literal = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!i) return literal;
    const cellJoin = words[i - 1].endsWith(')') && /^\p{Lu}/u.test(word);
    return (cellJoin ? '\\s*' : '\\s+') + literal;
  });
  const pattern = new RegExp(parts.join(''), 'u');
  for (const paragraph of text.split(/(?:\r?\n)[^\S\r\n]*(?:\r?\n)/)) {
    if (/[`{};="]|^\s{4}|^\s*(?:#|\$|>|\/\/)|\n[ \t]/m.test(paragraph)) continue;
    const match = paragraph.match(pattern);
    if (match) return match[0];
  }
  return null;
}

export function parseSupportedAnswer(raw: string | undefined, passages: AnswerPassage[]) {
  if (!raw || raw.trim() === 'NOT_FOUND') return null;
  let parsed;
  try { parsed = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i, '$1')); }
  catch { return null; }
  const items = Array.isArray(parsed) ? parsed : parsed?.claims;
  if (!Array.isArray(items) || !items.length) return null;
  const claims: Claim[] = [];
  for (const claim of items) {
    if (typeof claim?.text !== 'string' || !claim.text.trim() || /\[\d+\]/.test(claim.text) ||
        !Array.isArray(claim.support) || !claim.support.length) return null;
    const support: Claim['support'] = [];
    for (const ref of claim.support) {
      const passage = passages.find(p => p.id === ref?.id);
      if (!passage || typeof ref.quote !== 'string') return null;
      const quote = sourceQuote(passage.text, ref.quote);
      if (quote === null) return null;
      support.push({ id: passage.id, quote });
    }
    claims.push({ text: claim.text.trim(), support });
  }
  return { ...renderClaims(claims), claims };
}

function renderClaims(claims: Claim[]) {
  const ids = [...new Set(claims.flatMap(c => c.support.map(s => s.id)))];
  const text = claims.map(c => c.text + ' ' + [...new Set(c.support.map(s => s.id))].map(id => '[' + id + ']').join(' ')).join('\n\n');
  return { text, ids };
}

// A model verdict cannot supply a missing qualifier. Require a witness in the
// quoted material before asking the reviewer to assess the rest of the claim.
export function claimsWithEvidenceForScope(question: string, claims: Claim[], passages: AnswerPassage[]) {
  const asksDefault = /\b(?:defaults?|out[- ]of[- ]the[- ]box|without (?:any )?configuration)\b/i;
  const orgScope = /\b(?:organi[sz]ations?|org[- ](?:wide|level)|enterprise[- ]wide)\b/i;
  return claims.flatMap(claim => {
    if (asksDefault.test(question) || asksDefault.test(claim.text)) {
      const values = claim.text.match(/\b\d+(?:\.\d+)*\b/g) ?? [];
      // Check the same statement, rather than borrowing "default" from an
      // unrelated paragraph in the passage or a different citation.
      const explicit = claim.support.some(ref => ref.quote.split(/\n|[.!?]\s+/).some(statement =>
        asksDefault.test(statement) && values.every(v => statement.match(/\b\d+(?:\.\d+)*\b/g)?.includes(v))));
      if (!explicit) return [];
    }
    if (orgScope.test(question) || orgScope.test(claim.text)) {
      const scoped = claim.support.filter(ref => orgScope.test(ref.quote) ||
        orgScope.test(passages.find(p => p.id === ref.id)?.section.split(' / ').at(-1) ?? ''));
      // Never carry a compound paraphrase across an unsupported scope. Offer
      // only the independently scoped excerpts to the relevance reviewer.
      if (scoped.length !== claim.support.length) return scoped.map(ref => ({
        text: ref.quote.replace(/^#{1,6}\s+([^\n]+)\n+/, '$1: ').trim(), support: [ref],
      }));
    }
    return [claim];
  });
}

// The reviewer can omit claims, but cannot add, rewrite, or change their sources.
export function reviewedAnswer(raw: string | undefined, claims: Claim[]) {
  let decisions;
  try { decisions = JSON.parse(raw ?? '').supported; } catch { return null; }
  if (!Array.isArray(decisions) || decisions.length !== claims.length || decisions.some(x => typeof x !== 'boolean')) return null;
  const accepted = claims.filter((_, i) => decisions[i]);
  return accepted.length ? renderClaims(accepted) : null;
}
