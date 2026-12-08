/**
 * Video Export & In-Browser Re-Encoder
 * Encodes canvas frames with burned-in privacy blur into a new modest video File.
 */

import { VideoBlurKeyframe, getInterpolatedBlurTargets, applyModestyBlurToCanvas } from './applyModestyBlur';
import { createVideoElementFromFile, seekVideoToTime } from './videoFrameExtractor';

export type ExportProgressCallback = (progress: number, stage: string) => void;

/**
 * Re-encodes video with burned-in modesty blur using deterministic canvas frame seeking
 */
export async function exportBlurredVideo(
  originalFile: File | Blob,
  keyframes: VideoBlurKeyframe[],
  onProgress?: ExportProgressCallback,
  signal?: AbortSignal,
): Promise<File> {
  if (typeof window === 'undefined') {
    throw new Error('Video export can only run in a browser environment');
  }

  onProgress?.(5, 'Initializing video re-encoder...');

  const { video, metadata, cleanup } = await createVideoElementFromFile(originalFile, signal);
  const targetVideo = video;
  let recorder: MediaRecorder | undefined;
  let capture: MediaStream | undefined;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = metadata.scaledWidth;
    canvas.height = metadata.scaledHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not create canvas 2D context');

    // Supported mime types check
    const mimeTypes = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ];

    let selectedMimeType = '';
    for (const mime of mimeTypes) {
      if (MediaRecorder.isTypeSupported(mime)) {
        selectedMimeType = mime;
        break;
      }
    }

    if (!selectedMimeType) {
      selectedMimeType = 'video/webm';
    }

    // Capture video stream from canvas
    const canvasStream = canvas.captureStream(25);
    capture = canvasStream;

    // Try to capture audio from the video element
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const audioStream = (targetVideo as any).captureStream?.() || (targetVideo as any).mozCaptureStream?.();
      if (audioStream) {
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length > 0) {
          canvasStream.addTrack(audioTracks[0]);
        }
      }
    } catch {
      // Fallback to video-only if audio extraction is unsupported
    }

    const recordedChunks: Blob[] = [];
    const mediaRecorder = new MediaRecorder(canvasStream, {
      mimeType: selectedMimeType,
      videoBitsPerSecond: 2500000, // 2.5 Mbps for crisp 720p
    });
    recorder = mediaRecorder;

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    const recordPromise = new Promise<Blob>((resolve, reject) => {
      mediaRecorder.onstop = () => {
        const outputBlob = new Blob(recordedChunks, { type: selectedMimeType });
        resolve(outputBlob);
      };
      mediaRecorder.onerror = (e) => {
        reject(new Error(`MediaRecorder error: ${e}`));
      };
    });

    // Start MediaRecorder
    mediaRecorder.start(100);

    const duration = Math.max(0.5, metadata.duration);
    const fps = 25;
    const frameInterval = 1 / fps;
    const totalFrames = Math.max(1, Math.ceil(duration * fps));

    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
      if (signal?.aborted) {
        mediaRecorder.stop();
        throw new Error('Video export cancelled by user');
      }

      const currentTime = Math.min(duration, frameIndex * frameInterval);
      // eslint-disable-next-line no-await-in-loop
      await seekVideoToTime(targetVideo, currentTime, signal);

      // Draw original video frame
      ctx.drawImage(targetVideo, 0, 0, canvas.width, canvas.height);

      // Find interpolated blur targets for current timestamp
      const targets = getInterpolatedBlurTargets(keyframes, currentTime);
      if (targets.length > 0) {
        applyModestyBlurToCanvas(ctx, canvas.width, canvas.height, targets);
      }

      const progressPercent = Math.min(99, Math.round(((frameIndex + 1) / totalFrames) * 100));
      onProgress?.(progressPercent, `Burning modesty blur into video (${progressPercent}%)...`);

      // Allow MediaRecorder to capture the canvas frame cleanly
      // eslint-disable-next-line no-await-in-loop
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 20);
      });
    }

    if (mediaRecorder.state === 'recording') {
      mediaRecorder.requestData();
      mediaRecorder.stop();
    }

    const outputBlob = await recordPromise;
    onProgress?.(100, 'Re-encoding complete');

    const extension = selectedMimeType.includes('mp4') ? '.mp4' : '.webm';
    const originalName = originalFile instanceof File ? originalFile.name : 'video.mp4';
    const baseName = originalName.replace(/\.[^/.]+$/, '');
    const finalFileName = `${baseName}_modest${extension}`;

    return new File([outputBlob], finalFileName, {
      type: outputBlob.type || selectedMimeType,
      lastModified: Date.now(),
    });
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    capture?.getTracks().forEach((track) => track.stop());
    cleanup();
  }
}
