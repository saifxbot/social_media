import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getFriendSuggestions } from './api';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('suggestions preserve eligible server results and exclude self and existing relationships', async () => {
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/users?suggestions=1&limit=30');
    return Response.json([
      { id: 'viewer', friendStatus: 'NONE' },
      { id: 'eligible', friendStatus: 'NONE' },
      { id: 'friend', friendStatus: 'FRIENDS' },
      { id: 'incoming', friendStatus: 'PENDING_INCOMING' },
      { id: 'outgoing', friendStatus: 'PENDING_OUTGOING' },
    ]);
  };
  assert.deepEqual(
    (await getFriendSuggestions('viewer')).map((user) => user.id),
    ['eligible'],
  );
});

test('a successful empty response remains a genuine empty list', async () => {
  globalThis.fetch = async () => Response.json([]);
  assert.deepEqual(await getFriendSuggestions('viewer'), []);
});

test('server and authorization failures reject instead of pretending no suggestions exist', async () => {
  for (const status of [401, 403, 500]) {
    globalThis.fetch = async () => Response.json({ error: 'Request failed' }, { status });
    await assert.rejects(getFriendSuggestions('viewer'), { status });
  }
});

test('network failures remain errors', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(getFriendSuggestions('viewer'), /Failed to fetch/);
});

test('invalid responses reject instead of being treated as an empty list', async () => {
  globalThis.fetch = async () => Response.json({ users: [] });
  await assert.rejects(getFriendSuggestions('viewer'), /Invalid friend suggestions response/);
});
