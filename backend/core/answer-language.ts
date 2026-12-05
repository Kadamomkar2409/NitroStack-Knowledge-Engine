type Language = 'Hindi' | 'Spanish' | 'English';

// Strong cues for supported languages. Leave ambiguous or other languages to
// the model rather than forcing every Latin-script question into English.
export function answerLanguage(text: string): Language | undefined {
  const words = text.toLowerCase().normalize('NFC').match(/\p{L}+/gu) ?? [];
  if (/\p{Script=Devanagari}/u.test(text) && /(?:है|हैं|कैसे|क्या|किस|लिए|में|से|कर|कौन|होता|चाहिए|और)/u.test(text)) return 'Hindi';
  if (/[¿¡]/.test(text) || words.some(w => ['qué','cómo','cuál','cuándo','dónde','quién','cuáles','puedo'].includes(w))) return 'Spanish';
  const spanish = words.filter(w => ['el','los','las','del','una','para','por','que','en','con','antes','después','cada','se','es','son','permite','de','la','un'].includes(w)).length;
  const english = words.filter(w => ['what','why','how','where','which','when','does','the','with','from','before','after','of','is','are','can','do','for','to','and'].includes(w)).length;
  if (spanish > english) return 'Spanish';
  if (english > spanish) return 'English';
  return undefined;
}

export function languageCompatible(text: string, expected: Language | undefined) {
  if (!expected) return true;
  if (expected === 'Hindi') return /\p{Script=Devanagari}/u.test(text);
  const observed = answerLanguage(text);
  // Short technical terms may be shared across languages; the semantic
  // reviewer must verify all claims, including lexically ambiguous ones.
  return observed === undefined || observed === expected;
}
