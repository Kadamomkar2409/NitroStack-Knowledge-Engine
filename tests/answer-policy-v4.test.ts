import assert from 'node:assert/strict';
import test from 'node:test';
import { answerLanguage, languageCompatible } from '../backend/core/answer-language.ts';
import { namedSource, parseSupportedAnswer, sourceQuote } from '../backend/core/answer-evidence.ts';

test('both claim envelopes require every reference to resolve to its quoted passage', () => {
  const text = 'API keys\nSign NitroStudio in to your organization.';
  const passages = [{ id: 2, text, title: 'Studio', section: 'Access' }];
  const claim = { text: 'Sign NitroStudio in to your organization.', support: [{ id: 2, quote: text }] };
  for (const wrap of [(items: unknown[]) => items, (items: unknown[]) => ({ claims: items })]) {
    const parse = (items: unknown[]) => parseSupportedAnswer(JSON.stringify(wrap(items)), passages);
    assert.deepEqual(parse([claim])?.claims, [claim]);
    for (const invalid of [null, [], { ...claim, support: [] },
      { ...claim, support: [{ id: 1, quote: text }] }, { ...claim, support: [{ id: 2, quote: 'unseen' }] }]) {
      assert.equal(parse([claim, invalid]), null);
    }
    assert.equal(parse([]), null);
  }
  assert.equal(parseSupportedAnswer(JSON.stringify(claim), passages), null);
  assert.equal(namedSource('Which Studio Guide section covers access?'), 'Studio Guide');
  assert.equal(namedSource('Which section covers access?'), null);
});

test('prose whitespace can vary, but review receives the original excerpt', () => {
  const line = 'API keys\nSign NitroStudio in to your organization.';
  assert.equal(sourceQuote(line, line.replace('\n', '  ')), line);
  const cells = '(default)The stateless protocol';
  assert.equal(sourceQuote(cells, cells.replace(')T', ') T')), cells);
  assert.equal(sourceQuote(line, 'Sign NitroStudio into your organization.'), null);
  assert.equal(sourceQuote(cells, '(default) the stateless protocol'), null);
  assert.equal(sourceQuote(line.replace('\n', '\n\n'), line.replace('\n', ' ')), null);
  assert.equal(sourceQuote('port: 3000, // Custom HTTP port', 'port: 30 00'), null);
  assert.equal(sourceQuote('const name = "two  words";', 'const name = "two words";'), null);
});

test('question language and delivered prose are checked separately from names and evidence', () => {
  const examples = [
    ['Hindi', 'यह कैसे काम करता है?', 'यह NitroStack में काम करता है।'],
    ['Spanish', '¿Cómo funciona NitroStack?', 'El servidor procesa la solicitud.'],
    ['English', 'How does NitroStack work?', 'The server processes the request.'],
  ] as const;
  for (const [language, question, answer] of examples) {
    assert.equal(answerLanguage(question), language);
    assert.ok(languageCompatible(answer, language));
    for (const [other,,translation] of examples) {
      if (other !== language) assert.equal(languageCompatible(translation, language), false);
    }
  }
  assert.equal(answerLanguage('MCP?'), undefined);
});
