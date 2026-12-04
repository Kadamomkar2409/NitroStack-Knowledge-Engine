export type AnswerPassage = { id: number; text: string; title: string; section: string };

// For explicit references such as "the Settings document", constrain evidence to
// the named document. A matching term inside a different document is insufficient.
export function namedSource(query: string) {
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

// Require a verifiable excerpt for every cited claim. Semantic support still needs evaluation.
export function parseSupportedAnswer(raw: string | undefined, passages: AnswerPassage[]) {
  if (!raw || raw.trim() === 'NOT_FOUND') return null;
  let parsed;
  try { parsed = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i, '$1')); }
  catch { return null; }
  if (!Array.isArray(parsed?.claims) || !parsed.claims.length) return null;
  const paragraphs: string[] = [];
  const cited = new Set<number>();
  for (const claim of parsed.claims) {
    if (typeof claim?.text !== 'string' || !claim.text.trim() || /\[\d+\]/.test(claim.text) ||
        !Array.isArray(claim.support) || !claim.support.length) return null;
    const ids = new Set<number>();
    for (const ref of claim.support) {
      const passage = passages.find(p => p.id === ref?.id);
      if (!passage || typeof ref.quote !== 'string' || !ref.quote.trim() || !passage.text.includes(ref.quote)) return null;
      ids.add(passage.id);
      cited.add(passage.id);
    }
    paragraphs.push(claim.text.trim() + ' ' + [...ids].map(id => '[' + id + ']').join(' '));
  }
  return { text: paragraphs.join('\n\n'), ids: [...cited] };
}
