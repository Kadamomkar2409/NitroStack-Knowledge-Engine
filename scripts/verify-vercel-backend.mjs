import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Run against a local standalone Vercel build. No credentials or provider calls required.
const output = resolve(process.argv[2] ?? '.vercel/output');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const functions = join(output, 'functions');
const entries = await readdir(functions, { recursive: true, withFileTypes: true });
const bundles = entries.filter(entry => entry.isDirectory() && entry.name.endsWith('.func'))
  .map(entry => relative(functions, join(entry.parentPath, entry.name)).split(sep).join('/'));
assert.deepEqual(bundles, ['api/dispatch.func'], 'Expected only the standalone API function');

const staticEntries = await readdir(join(output, 'static'), { recursive: true });
assert.ok(staticEntries.every(name => name === '.gitkeep'), 'Unexpected public files in backend output');
const config = await json(join(output, 'config.json'));
assert.equal(config.version, 3);
for (const path of ['/api/session', '/api/eval/runs', '/api/usage']) {
  const route = config.routes.find(rule => rule.src && new RegExp(rule.src).test(path));
  assert.ok(route?.dest, 'Missing API rewrite for ' + path);
  const destination = new URL(path.replace(new RegExp(route.src), route.dest), 'http://localhost');
  assert.equal(destination.pathname, '/api/dispatch');
  assert.equal(destination.searchParams.get('__route'), path.slice('/api/'.length));
}
const dir = join(functions, bundles[0]);
const fn = await json(join(dir, '.vc-config.json'));
assert.equal(fn.runtime, 'nodejs24.x');
assert.equal(fn.maxDuration, 120);
const { default: handler } = await import(pathToFileURL(join(dir, fn.handler)).href);
const denied = await handler.fetch(new Request('http://localhost/api/dispatch?__route=session'));
assert.equal(denied.status, 401);
assert.equal((await denied.json()).error.code, 'unauthorized');
console.log('Passed: one Node 24 dispatch function, API rewrites, static file allowlist and packaged handler authentication.');
