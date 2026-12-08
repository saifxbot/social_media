/* eslint-disable */
// Global ONNX Runtime loader from CDN to avoid Next.js / Turbopack bundling issues with import.meta

const ORT_CDN_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort.min.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ortInstance: any = null;
let loadingPromise: Promise<any> | null = null;
let configured = false;

function configureRuntime(ort: any) {
  if (!configured) {
    // WASM inference runs away from the UI thread. Probe blob workers because CSP
    // can prohibit them; keep the existing main-thread runtime in that case.
    let workerUrl: string | undefined;
    try {
      if (typeof Worker !== 'undefined') {
        workerUrl = URL.createObjectURL(new Blob([''], { type: 'application/javascript' }));
        const probe = new Worker(workerUrl);
        probe.terminate();
        ort.env.wasm.proxy = true;
        ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
      }
    } catch {
      ort.env.wasm.proxy = false;
    } finally {
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    }
    configured = true;
  }
  return ort;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getOrt(): Promise<any> {
  if (typeof window === 'undefined') {
    throw new Error('ONNX Runtime Web can only be loaded in the browser');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (ortInstance || (window as any).ort) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ortInstance = ortInstance || (window as any).ort;
    return configureRuntime(ortInstance);
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${ORT_CDN_URL}"]`);
    if (existingScript) {
      existingScript.addEventListener('load', () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ortInstance = (window as any).ort;
        resolve();
      });
      existingScript.addEventListener('error', () => {
        reject(new Error('Failed to load ONNX Runtime Web from CDN'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = ORT_CDN_URL;
    script.async = true;
    script.onload = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ortInstance = (window as any).ort;
      console.log('[ONNX Runtime] WebAssembly runtime loaded from CDN');
      resolve();
    };
    script.onerror = () => reject(new Error('Failed to load ONNX Runtime Web from CDN'));
    document.head.appendChild(script);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }).then(() => configureRuntime(ortInstance || (window as any).ort));

  return loadingPromise;
}
