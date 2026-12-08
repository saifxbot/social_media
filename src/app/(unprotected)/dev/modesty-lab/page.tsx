'use client';

/**
 * Local harness for the production client modesty pipeline.
 * Images → useModestyFilterV2 (BLOCK / BLUR hijab / ALLOW)
 * Videos → useVideoModesty (BLUR keyframes + re-encode / ALLOW)
 *
 * Usage (staff with User.adminRole): http://localhost:3000/dev/modesty-lab
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useModestyFilterV2 } from '@/features/ai/hooks/useModestyFilterV2';
import { useVideoModesty } from '@/hooks/useVideoModesty';

type Kind = 'image' | 'video' | null;

function isVideo(file: File) {
  return file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(file.name);
}

function isImage(file: File) {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ModestyLabPage() {
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<Kind>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [debugJson, setDebugJson] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { processImage } = useModestyFilterV2();
  const {
    processVideo,
    cancel: cancelVideo,
    reset: resetVideo,
    status: videoStatus,
    progress: videoProgress,
    stage: videoStage,
  } = useVideoModesty();

  useEffect(() => {
    try {
      window.localStorage.setItem('MODESTY_DEBUG', '1');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!resultBlob) {
      setResultUrl(null);
      return;
    }
    const url = URL.createObjectURL(resultBlob);
    setResultUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [resultBlob]);

  const reset = useCallback(() => {
    setResultBlob(null);
    setVerdict('');
    setReason('');
    setDebugJson('');
    setErr(null);
    resetVideo();
  }, [resetVideo]);

  const onPick = useCallback(
    (f: File | null) => {
      reset();
      setFile(f);
      if (!f) {
        setKind(null);
        return;
      }
      if (isVideo(f)) setKind('video');
      else if (isImage(f)) setKind('image');
      else {
        setKind(null);
        setErr('Unsupported file type (use image or video)');
      }
    },
    [reset],
  );

  const run = useCallback(async () => {
    if (!file || !kind) return;
    setBusy(true);
    setErr(null);
    setResultBlob(null);
    setVerdict('');
    setReason('');
    setDebugJson('');

    try {
      if (kind === 'image') {
        const r = await processImage(file);
        setReason(r.reason || '');
        setDebugJson(JSON.stringify(r.debug ?? {}, null, 2));
        if (r.isBlocked) {
          setVerdict('BLOCK (discard)');
          setResultBlob(null);
        } else if (r.isModified) {
          setVerdict('BLUR');
          setResultBlob(r.file instanceof Blob ? r.file : new Blob([r.file]));
        } else {
          setVerdict('ALLOW');
          setResultBlob(file);
        }
      } else {
        const r = await processVideo(file);
        setReason(r.reason);
        setVerdict(r.decision);
        if (r.decision === 'BLOCK') {
          setResultBlob(null);
        } else {
          setResultBlob(r.file);
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [file, kind, processImage, processVideo]);

  const progressLabel = useMemo(() => {
    if (kind !== 'video') return null;
    if (!busy && videoStatus === 'IDLE') return null;
    return `${videoStatus} ${videoProgress}% — ${videoStage || ''}`;
  }, [busy, kind, videoProgress, videoStage, videoStatus]);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-6 font-sans text-foreground">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Modesty lab</h1>
        <p className="text-sm text-muted-foreground">
          Staff-only. Client pipeline harness: images via EfficientNetV2 + aggregation (BLOCK
          immodest), videos via adaptive scan + blur re-encode. Open the browser console for{' '}
          <code>MODESTY_DEBUG</code> logs.
        </p>
      </header>

      <label className="flex cursor-pointer flex-col gap-2 rounded-lg border border-dashed border-border p-6">
        <span className="text-sm font-medium">Drop or choose image / video</span>
        <input
          type="file"
          accept="image/*,video/*"
          className="text-sm"
          onChange={(e) => onPick(e.target.files?.[0] ?? null)}
        />
        {file && (
          <span className="text-xs text-muted-foreground">
            {file.name} ({kind}) — {(file.size / 1024 / 1024).toFixed(2)} MB
          </span>
        )}
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!file || !kind || busy}
          onClick={run}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40">
          {busy ? 'Running…' : 'Run modesty filter'}
        </button>
        {kind === 'video' && busy && (
          <button
            type="button"
            onClick={() => cancelVideo()}
            className="rounded-md border border-border px-4 py-2 text-sm">
            Cancel
          </button>
        )}
        {resultBlob && !String(verdict).startsWith('BLOCK') && (
          <button
            type="button"
            onClick={() =>
              downloadBlob(resultBlob, `modesty-${file?.name || (kind === 'video' ? 'out.webm' : 'out.jpg')}`)
            }
            className="rounded-md border border-border px-4 py-2 text-sm">
            Download result
          </button>
        )}
      </div>

      {progressLabel && <p className="text-sm text-muted-foreground">{progressLabel}</p>}
      {err && <p className="text-sm text-destructive">{err}</p>}

      {verdict && (
        <section className="space-y-2 rounded-lg border border-border p-4">
          <p className="text-lg font-semibold">
            Verdict:{' '}
            <span
              className={
                verdict.startsWith('BLOCK')
                  ? 'text-destructive'
                  : verdict === 'BLUR'
                    ? 'text-amber-600'
                    : 'text-emerald-600'
              }>
              {verdict}
            </span>
          </p>
          {reason && <p className="text-sm text-muted-foreground">{reason}</p>}
          {verdict.startsWith('BLOCK') && (
            <p className="text-sm">
              Image/video would be discarded — no output file (same as upload reject).
            </p>
          )}
        </section>
      )}

      {resultUrl && kind === 'image' && !verdict.startsWith('BLOCK') && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resultUrl} alt="Modesty result" className="max-h-[480px] rounded-md border border-border" />
      )}
      {resultUrl && kind === 'video' && !verdict.startsWith('BLOCK') && (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video src={resultUrl} controls className="max-h-[480px] w-full rounded-md border border-border" />
      )}

      {debugJson && (
        <details className="text-xs">
          <summary className="cursor-pointer">Debug JSON (image)</summary>
          <pre className="mt-2 overflow-auto rounded-md bg-muted p-3">{debugJson}</pre>
        </details>
      )}
    </main>
  );
}
