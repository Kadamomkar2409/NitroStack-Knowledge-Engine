import assert from 'node:assert/strict';
import test from 'node:test';
import { answerLanguage, languageCompatible } from '../backend/core/answer-language.ts';
import { sourceQuote } from '../backend/core/answer-evidence.ts';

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
