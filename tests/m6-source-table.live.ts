import assert from 'node:assert/strict';
import { fetchCorpusPage } from '../backend/core/ingest.ts';

// exact-21's original indexed label contained "portnumber3000Port".
const page = await fetchCorpusPage('https://docs.nitrostack.ai/docs/getting-started/core-concepts/bootstrap');
const text = page.pages[0].text;
assert.match(text, /port\s*\|\s*number\s*\|\s*3000\s*\|\s*Port for HTTP listeners/i);
assert.doesNotMatch(text, /portnumber3000Port/);
console.log('Public Bootstrap source parses with separate property, type, default and description cells.');
