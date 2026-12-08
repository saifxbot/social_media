import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anonymousViewer, isFromAnotherOrigin, networkOf, readViewReport } from '@/lib/media/viewReports';

test("only the app's own pages may report watch time", () => {
  const at = (h: Record<string, string>) => isFromAnotherOrigin(new Headers({ host: 'amanah.example', ...h }));
  assert.equal(at({ 'sec-fetch-site': 'same-origin' }), false);
  assert.equal(at({ 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }), true);
  // A sibling subdomain is another site's page too.
  assert.equal(at({ 'sec-fetch-site': 'same-site', origin: 'https://other.amanah.example' }), true);
  // Browsers without Sec-Fetch-Site: judged by Origin.
  assert.equal(at({ origin: 'https://amanah.example' }), false);
  assert.equal(at({ origin: 'https://evil.example' }), true);
  assert.equal(at({ origin: 'null' }), true);
  // Not a browser a page can steer (curl, the mobile app).
  assert.equal(at({}), false);
});

test('anonymous viewers are told apart only by the header the proxy sets', () => {
  const headers = new Headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1, 203.0.113.7' });
  assert.equal(anonymousViewer(headers, 'x-real-ip'), '203.0.113.7');
  // X-Forwarded-For: the entry the proxy appended, not the one the client sent.
  assert.equal(anonymousViewer(headers, 'x-forwarded-for'), '203.0.113.7');
  // Without a trusted header, everyone anonymous is one viewer.
  assert.equal(anonymousViewer(headers, undefined), 'unknown');
  assert.equal(anonymousViewer(new Headers(), 'x-real-ip'), 'unknown');
  assert.equal(anonymousViewer(new Headers({ 'x-real-ip': 'not an address' }), 'x-real-ip'), 'unknown');
});

test('an IPv6 subscriber is one viewer however many addresses of its /64 it uses', () => {
  assert.equal(networkOf('2001:db8:1:2:aaaa::1'), '2001:0db8:0001:0002::/64');
  assert.equal(networkOf('2001:db8:1:2:ffff:ffff:ffff:ffff'), '2001:0db8:0001:0002::/64');
  assert.equal(networkOf('2001:db8::1'), '2001:0db8:0000:0000::/64');
  assert.equal(networkOf('::1'), '0000:0000:0000:0000::/64');
  assert.equal(networkOf('fe80::1%eth0'), 'fe80:0000:0000:0000::/64');
  assert.equal(networkOf('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(networkOf('203.0.113.7'), '203.0.113.7');
  assert.equal(networkOf('1::2::3'), null);
  assert.equal(networkOf('2001:db8:zz::1'), null);
});

test('reports are small JSON bodies with a URL and a sane number of seconds', async () => {
  const post = (body: string) => new Request('https://amanah.example/api/media/views', { method: 'POST', body });
  const src = 'https://media.example/media/a_720p.mp4';
  assert.deepEqual(await readViewReport(post(JSON.stringify({ src, watchedSeconds: 12.5 }))), {
    src,
    watchedSeconds: 12.5,
  });
  assert.equal(await readViewReport(post('not json')), null);
  assert.equal(await readViewReport(post(JSON.stringify({ src, watchedSeconds: -1 }))), null);
  assert.equal(await readViewReport(post(JSON.stringify({ src, watchedSeconds: 1e9 }))), null);
  assert.equal(await readViewReport(post(JSON.stringify({ src: 42, watchedSeconds: 1 }))), null);
  // Nothing large is read into memory, whether or not it says how large it is.
  assert.equal(await readViewReport(post(JSON.stringify({ src: 'x'.repeat(5000), watchedSeconds: 1 }))), null);
  const chunked = new Request('https://amanah.example/api/media/views', {
    method: 'POST',
    body: new ReadableStream({
      start(controller) {
        for (let i = 0; i < 10; i += 1) controller.enqueue(new TextEncoder().encode('x'.repeat(1000)));
        controller.close();
      },
    }),
    duplex: 'half',
  } as RequestInit);
  assert.equal(await readViewReport(chunked), null);
});
