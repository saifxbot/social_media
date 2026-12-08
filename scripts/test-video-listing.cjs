const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const ts = require('typescript');

const source = readFileSync('src/lib/client_data_fetching/getVideoListing.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

function loadClient(fetch) {
  const exports = {};
  new Function('exports', 'fetch', compiled)(exports, fetch);
  return exports;
}

test('preview and full listing keep zero-like videos and use the same latest/type filters', async () => {
  const requests = [];
  const videos = [{ id: 1, videoLikes: 0 }, { id: 2, videoLikes: 3 }, { id: 3, videoLikes: 0 }];
  const client = loadClient(async (url) => {
    requests.push(new URL(url, 'http://localhost').searchParams);
    return { ok: true, json: async () => ({ videos, pagination: { page: 1, hasMore: false } }) };
  });
  for (const type of ['SHORT', 'VIDEO']) {
    assert.deepEqual((await client.getVideoListing({ type, limit: 10 })).videos, videos);
    assert.deepEqual((await client.getVideoListing({ type, limit: 24 })).videos, videos);
    for (const request of requests.splice(0)) {
      assert.equal(request.get('filter'), 'latest');
      assert.equal(request.get('type'), type);
    }
  }
});

test('loads subsequent pages with search and cancellation, then stops at the last page', async () => {
  const controller = new AbortController();
  const client = loadClient(async (url, options) => {
    const params = new URL(url, 'http://localhost').searchParams;
    assert.equal(params.get('search'), 'علم & history');
    assert.equal(options.signal, controller.signal);
    const page = Number(params.get('page'));
    return { ok: true, json: async () => ({ videos: [{ id: page }], pagination: { page, hasMore: page < 2 } }) };
  });
  const options = { type: 'SHORT', search: ' علم & history ', signal: controller.signal };
  const first = await client.getVideoListing(options);
  const next = client.getNextVideoListingPage(first);
  assert.equal(next, 2);
  const last = await client.getVideoListing({ ...options, page: next });
  assert.equal(last.videos[0].id, 2);
  assert.equal(client.getNextVideoListingPage(last), undefined);
});

test('request failures remain errors instead of silently appearing as an empty list', async () => {
  const client = loadClient(async () => ({ ok: false }));
  await assert.rejects(client.getVideoListing({ type: 'VIDEO' }), /Failed to load videos/);
});
