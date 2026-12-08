import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waitForLiveConnection } from '../connection';

class Peer extends EventTarget {
  connectionState: RTCPeerConnectionState = 'connecting';
  change(state: RTCPeerConnectionState) {
    this.connectionState = state;
    this.dispatchEvent(new Event('connectionstatechange'));
  }
  get pc() { return this as unknown as RTCPeerConnection; }
}

test('negotiating and disconnected peers do not announce success', async () => {
  const peer = new Peer();
  let connected = false;
  const waiting = waitForLiveConnection(peer.pc, 1000).then(() => { connected = true; });
  peer.change('disconnected');
  await Promise.resolve();
  assert.equal(connected, false);
  peer.change('connected');
  await waiting;
  assert.equal(connected, true);
});

test('accepts an already connected peer', async () => {
  const peer = new Peer();
  peer.change('connected');
  await waitForLiveConnection(peer.pc);
});

test('rejects failed and closed connections', async () => {
  for (const state of ['failed', 'closed'] as const) {
    const peer = new Peer();
    const waiting = waitForLiveConnection(peer.pc);
    peer.change(state);
    await assert.rejects(waiting, /failed/);
  }
});

test('rejects a connection that never establishes', async () => {
  await assert.rejects(waitForLiveConnection(new Peer().pc, 5), /timed out/);
});
