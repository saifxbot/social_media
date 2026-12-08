import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the real browser modules with deterministic media/AI adapters.
function loadModule(file: string, imports: Record<string, unknown> = {}, globals: Record<string, unknown> = {}) {
  const source = readFileSync(file, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: Record<string, any> = {};
  vm.runInNewContext(output, {
    exports, require: (name: string) => {
      assert.ok(name in imports, `Unexpected import: ${name}`);
      return imports[name];
    }, console, setTimeout, clearTimeout, setInterval, clearInterval, AbortController,
    ...globals,
  });
  return exports;
}

test('dense scan reuses safe sparse frames without losing sensitive keyframes', async () => {
  let time = 0;
  let cleaned = false;
  const calls: number[] = [];
  const scanner = loadModule('src/lib/modesty/videoModeration.ts', {
    './personDetection': {
      loadDetectionModel: async () => {},
      detectPersons: async () => {
        calls.push(time);
        if (time === 0) return [
          { bbox: [0, 0, 10, 10], gender: 'female', confidence: 1 },
          { bbox: [10, 10, 20, 20], gender: 'male', confidence: 1 },
        ];
        return time === 0.5 ? [{ bbox: [0, 0, 10, 10], gender: 'female', confidence: 1 }] : [];
      },
    },
    './videoFrameExtractor': {
      createVideoElementFromFile: async () => ({ video: {}, metadata: { duration: 3, scaledWidth: 10, scaledHeight: 10 }, cleanup: () => { cleaned = true; } }),
      seekVideoToTime: async (_video: unknown, timestamp: number) => { time = timestamp; },
      calculateHistogram: () => [], compareHistograms: () => 1,
    },
    './modestyDebug': { modestyDebugLog: () => {} },
  }, { document: { createElement: () => ({ getContext: () => ({ drawImage: () => {} }) }) } });
  const result = await scanner.moderateVideoWithAdaptiveSampling({});
  assert.equal(result.decision, 'BLUR');
  assert.deepEqual(Array.from(result.blurKeyframes, (frame: any) => frame.timestamp), [0, 0.5]);
  assert.equal(new Set(calls).size, calls.length);
  assert.deepEqual(calls, [0, 1, 2, 0.5, 1.5, 2.5, 3]);
  assert.equal(cleaned, true);
  assert.ok(result.blurKeyframes.every((frame: any) => frame.targets.length === 1));
});

test('cancelling a video seek immediately removes listeners', async () => {
  const extractor = loadModule('src/lib/modesty/videoFrameExtractor.ts');
  class Video extends EventTarget {
    duration = 900;
    currentTime = 0;
    listeners = new Set<string>();
    override addEventListener(type: string, callback: any, options?: any) {
      this.listeners.add(type); super.addEventListener(type, callback, options);
    }
    override removeEventListener(type: string, callback: any) {
      this.listeners.delete(type); super.removeEventListener(type, callback);
    }
  }
  const video = new Video();
  const controller = new AbortController();
  const pending = extractor.seekVideoToTime(video, 100, controller.signal);
  controller.abort();
  await assert.rejects(pending);
  assert.equal(video.listeners.size, 0);
});

test('cancelling metadata loading releases the hidden video and object URL', async () => {
  let removed = false;
  let revoked = false;
  class Video extends EventTarget {
    style = { cssText: '' };
    readyState = 0;
    parentNode = { removeChild: () => { removed = true; } };
    pause() {}
    load() {}
    removeAttribute() {}
  }
  const video = new Video();
  const extractor = loadModule('src/lib/modesty/videoFrameExtractor.ts', {}, {
    window: {}, document: { createElement: () => video, body: { appendChild: () => {} } },
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => { revoked = true; } },
  });
  const controller = new AbortController();
  const loading = extractor.createVideoElementFromFile({}, controller.signal);
  controller.abort();
  await assert.rejects(loading);
  assert.equal(removed, true);
  assert.equal(revoked, true);
});

for (const blocked of [false, true]) {
  test(`ONNX worker configuration handles ${blocked ? 'blocked' : 'available'} workers`, async () => {
    const ort = { env: { wasm: { proxy: false, wasmPaths: '' } } };
    let terminated = false;
    let revoked = false;
    const runtime = loadModule('src/lib/modesty/ortLoader.ts', {}, {
      window: { ort }, Blob,
      Worker: class {
        constructor() { if (blocked) throw new Error('CSP blocks workers'); }
        terminate() { terminated = true; }
      },
      URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => { revoked = true; } },
    });
    await runtime.getOrt();
    assert.equal(ort.env.wasm.proxy, !blocked);
    assert.equal(terminated, !blocked);
    assert.equal(revoked, true);
  });
}

test('an old cancelled scan cannot cancel or complete its replacement', async () => {
  const pending: Array<(value: unknown) => void> = [];
  const hook = loadModule('src/hooks/useVideoModesty.ts', {
    react: {
      useState: () => [undefined, () => {}], useRef: (current: unknown) => ({ current }),
      useCallback: (callback: unknown) => callback, useEffect: () => {},
    },
    '@/lib/modesty/videoModeration': { moderateVideoWithAdaptiveSampling: () => new Promise((resolve) => pending.push(resolve)) },
    '@/lib/modesty/videoExport': { exportBlurredVideo: () => { throw new Error('Unexpected export'); } },
  }).useVideoModesty();
  const old = hook.processVideo({});
  const replacement = hook.processVideo({});
  pending[0]({ decision: 'ALLOW', reason: 'safe' });
  await assert.rejects(old);
  hook.cancel();
  pending[1]({ decision: 'ALLOW', reason: 'safe' });
  await assert.rejects(replacement);
});
