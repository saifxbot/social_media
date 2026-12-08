'use client';

import { isAllowedChatVideoType } from '@/lib/messaging/mediaUrl';

export const MAX_CHAT_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_CHAT_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_CHAT_VIDEO_DURATION_SEC = 300; // 5 minutes subject to change
export const MAX_CHAT_VIDEO_HEIGHT = 720;
export const CHAT_IMAGE_JPEG_QUALITY = 0.8;

function pickRecorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? null;
}

/** Downscale + JPEG for chat photos. Falls back to the original file on failure. */
export async function compressChatImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', CHAT_IMAGE_JPEG_QUALITY),
    );
    if (!blob || blob.size === 0) return file;
    if (blob.size >= file.size && file.type === 'image/jpeg') return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function loadVideoElement(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.crossOrigin = 'anonymous';
    const url = URL.createObjectURL(file);

    const fail = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to read video'));
    };

    video.onerror = fail;
    video.onloadedmetadata = () => {
      if (!Number.isFinite(video.duration) || video.duration === 0) {
        const onSeek = () => {
          video.removeEventListener('seeked', onSeek);
          resolve({ video, url });
        };
        video.addEventListener('seeked', onSeek);
        try {
          video.currentTime = 1e-6;
        } catch {
          resolve({ video, url });
        }
        return;
      }
      resolve({ video, url });
    };
    video.src = url;
  });
}

function waitForSeek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - time) < 0.05 && video.readyState >= 2) {
      resolve();
      return;
    }
    const done = () => {
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done);
    try {
      video.currentTime = time;
    } catch {
      resolve();
    }
  });
}

function waitForEnded(video: HTMLVideoElement, durationSec: number): Promise<void> {
  return new Promise((resolve) => {
    const hardStopMs = Math.ceil(durationSec * 1000) + 1500;
    const timer = window.setTimeout(() => resolve(), hardStopMs);

    const finish = () => {
      window.clearTimeout(timer);
      resolve();
    };

    if (video.ended) {
      finish();
      return;
    }
    video.onended = finish;
  });
}

async function stopRecorder(recorder: MediaRecorder, chunks: Blob[], mime: string): Promise<Blob> {
  if (recorder.state === 'inactive') {
    return new Blob(chunks, { type: mime.split(';')[0] });
  }

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed'));
  });

  try {
    recorder.requestData();
  } catch {
    /* ignore */
  }
  recorder.stop();

  return await Promise.race([
    stopped,
    new Promise<Blob>((_, reject) =>
      window.setTimeout(() => reject(new Error('MediaRecorder stop timeout')), 4000),
    ),
  ]);
}

export type ChatVideoValidationError = 'tooLong' | 'tooLarge' | 'badType';

export async function validateChatVideo(file: File): Promise<ChatVideoValidationError | null> {
  if (!isAllowedChatVideoType(file.type)) return 'badType';
  if (file.size > MAX_CHAT_VIDEO_BYTES) return 'tooLarge';
  let url: string | null = null;
  try {
    const loaded = await loadVideoElement(file);
    url = loaded.url;
    const { video } = loaded;
    if (Number.isFinite(video.duration) && video.duration > MAX_CHAT_VIDEO_DURATION_SEC) {
      return 'tooLong';
    }
  } catch {
    // Duration unknown — server still enforces size; allow select.
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  return null;
}

/**
 * Re-encode chat video with MediaRecorder.
 * Prefers video.captureStream (reliable). Uses canvas only when downscaling >720p.
 */
export async function compressChatVideo(file: File): Promise<File> {
  const mime = pickRecorderMime();
  if (!mime) return file;

  let srcUrl: string | null = null;
  let video: HTMLVideoElement | null = null;
  let stream: MediaStream | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let rafId = 0;
  let recorder: MediaRecorder | null = null;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    stream?.getTracks().forEach((t) => t.stop());
    if (canvasEl?.parentNode) canvasEl.parentNode.removeChild(canvasEl);
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    if (srcUrl) URL.revokeObjectURL(srcUrl);
  };

  try {
    const loaded = await loadVideoElement(file);
    video = loaded.video;
    srcUrl = loaded.url;

    const duration = video.duration;
    const srcH = video.videoHeight || 0;
    const srcW = video.videoWidth || 0;

    if (!Number.isFinite(duration) || duration <= 0) {
      cleanup();
      return file;
    }
    if (duration > MAX_CHAT_VIDEO_DURATION_SEC) {
      cleanup();
      throw new Error('VIDEO_TOO_LONG');
    }

    // Already small enough — skip re-encode (server still transcodes for Bunny).
    if (file.size <= 4 * 1024 * 1024 && srcH <= MAX_CHAT_VIDEO_HEIGHT) {
      cleanup();
      return file;
    }

    const needsDownscale = srcH > MAX_CHAT_VIDEO_HEIGHT;
    const maybeCapture = video as HTMLVideoElement & { captureStream?: () => MediaStream };
    const canCaptureVideo = typeof maybeCapture.captureStream === 'function';

    await waitForSeek(video, 0);
    await video.play();

    // Let the first decoded frame land before capturing.
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

    if (needsDownscale) {
      const scale = MAX_CHAT_VIDEO_HEIGHT / Math.max(srcH, 1);
      const width = Math.max(2, Math.round((srcW * scale) / 2) * 2);
      const height = Math.max(2, Math.round((srcH * scale) / 2) * 2);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      // Some browsers only emit canvas.captureStream frames when the canvas is in the document.
      canvas.style.cssText = 'position:fixed;left:-99999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(canvas);
      canvasEl = canvas;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        cleanup();
        return file;
      }

      ctx.drawImage(video, 0, 0, width, height);
      stream = canvas.captureStream(30);

      if (canCaptureVideo) {
        const audioSource = maybeCapture.captureStream!();
        for (const track of audioSource.getAudioTracks()) {
          stream.addTrack(track);
        }
      }

      const draw = () => {
        if (!video || video.ended || video.paused) return;
        ctx.drawImage(video, 0, 0, width, height);
        rafId = requestAnimationFrame(draw);
      };
      rafId = requestAnimationFrame(draw);
    } else if (canCaptureVideo) {
      stream = maybeCapture.captureStream!();
    } else {
      cleanup();
      return file;
    }

    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 2_500_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.start(250);

    await waitForEnded(video, duration);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    video.pause();

    // One last paint so canvas stream has a final frame.
    if (canvasEl) {
      const ctx = canvasEl.getContext('2d');
      if (ctx && video) {
        ctx.drawImage(video, 0, 0, canvasEl.width, canvasEl.height);
      }
    }

    const blob = await stopRecorder(recorder, chunks, mime);

    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (canvasEl?.parentNode) canvasEl.parentNode.removeChild(canvasEl);
    canvasEl = null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(srcUrl);
    srcUrl = null;

    if (!blob.size || blob.size >= file.size) return file;

    return new File([blob], file.name.replace(/\.[^.]+$/, '.webm'), {
      type: blob.type || 'video/webm',
    });
  } catch (err) {
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* ignore */
    }
    cleanup();
    if (err instanceof Error && err.message === 'VIDEO_TOO_LONG') throw err;
    return file;
  }
}
