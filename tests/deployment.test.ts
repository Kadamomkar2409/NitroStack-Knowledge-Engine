import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import config from '../next.config.ts';
import backend from '../backend/api/dispatch.ts';
import { GET } from '../app/api/[...route]/route.ts';

test('main requires a separate release for either Vercel project root', async () => {
  for (const path of ['../vercel.json', '../backend/vercel.json']) {
    const manifest = JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
    assert.deepEqual(manifest.git.deploymentEnabled, { main: false }, path);
  }
});

test('frontend proxy requires TLS for remote workspace credentials', async (t) => {
  const original = process.env.BACKEND_URL;
  t.after(() => {
    if (original === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = original;
  });
  for (const origin of ['http://service.example', 'http://localhost.example', 'https://account@service.example']) {
    process.env.BACKEND_URL = origin;
    await assert.rejects(async () => config.rewrites!(), /BACKEND_URL/);
  }
  for (const origin of ['https://service.example', 'http://127.0.0.1:3100', 'http://[::1]:3100']) {
    process.env.BACKEND_URL = origin;
    assert.deepEqual(await config.rewrites!(), {
      beforeFiles: [{ source: '/api/:path*', destination: origin + '/api/:path*' }],
    });
  }
  delete process.env.BACKEND_URL;
  assert.deepEqual(await config.rewrites!(), []);
});

test('frontend and standalone API challenge unauthorized reads without granting cross-origin access', async () => {
  const headers = { Origin: 'https://other.example' };
  const responses = [
    await GET(new Request('http://localhost/api/session', { headers }), { params: Promise.resolve({ route: ['session'] }) }),
    await backend.fetch(new Request('http://localhost/api/dispatch?__route=session', { headers })),
    await backend.fetch(new Request('http://localhost/api/session', {
      method: 'OPTIONS', headers: { ...headers, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    })),
  ];
  for (const response of responses) {
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('WWW-Authenticate'), 'Bearer');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal((await response.json()).error.code, 'unauthorized');
  }
});
