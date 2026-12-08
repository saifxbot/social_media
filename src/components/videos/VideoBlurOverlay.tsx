'use client';

/* eslint-disable no-console */

import React, { useEffect, useRef } from 'react';
import type { RuntimeBlurBox } from '@/hooks/useRuntimeVideoModesty';
import { modestyDebugLog } from '@/lib/modesty/modestyDebug';

interface VideoBlurOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  blurBoxes: RuntimeBlurBox[];
  blurStrength?: number;
  enabled?: boolean;
  className?: string;
}

/**
 * Real-Time Canvas Overlay for Video Player Modesty Blurring
 * Composites dynamic Gaussian blur over detected immodest regions while keeping the rest unblurred.
 */
export function VideoBlurOverlay({
  videoRef,
  blurBoxes,
  blurStrength = 24,
  enabled = true,
  className = '',
}: VideoBlurOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    modestyDebugLog('[VideoBlurOverlay]', {
      enabled,
      boxCount: blurBoxes.length,
      boxes: blurBoxes.map((b) => ({
        x1: +b.x1.toFixed(1),
        y1: +b.y1.toFixed(1),
        x2: +b.x2.toFixed(1),
        y2: +b.y2.toFixed(1),
        conf: +b.confidence.toFixed(3),
      })),
    });
  }, [enabled, blurBoxes]);

  // Synchronized Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;

    if (!canvas || !video || !enabled) {
      modestyDebugLog('[VideoBlurOverlay] render idle', {
        hasCanvas: !!canvas,
        hasVideo: !!video,
        enabled,
      });
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return undefined;
    }

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let isRunning = true;

    const render = () => {
      if (!isRunning) return;

      const { clientWidth, clientHeight } = canvas;
      const { videoWidth, videoHeight } = video;

      if (clientWidth === 0 || clientHeight === 0 || videoWidth === 0 || videoHeight === 0) {
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      // Ensure canvas pixel buffer matches display resolution
      if (canvas.width !== clientWidth || canvas.height !== clientHeight) {
        canvas.width = clientWidth;
        canvas.height = clientHeight;
      }

      if (blurBoxes.length === 0 || (video.paused && video.readyState < 2)) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      // Calculate video display rectangle within letterboxed canvas container
      const videoAspect = videoWidth / videoHeight;
      const containerAspect = clientWidth / clientHeight;

      let renderWidth = clientWidth;
      let renderHeight = clientHeight;
      let offsetX = 0;
      let offsetY = 0;

      if (containerAspect > videoAspect) {
        renderWidth = clientHeight * videoAspect;
        offsetX = (clientWidth - renderWidth) / 2;
      } else {
        renderHeight = clientWidth / videoAspect;
        offsetY = (clientHeight - renderHeight) / 2;
      }

      const scaleX = renderWidth / videoWidth;
      const scaleY = renderHeight / videoHeight;

      // Clear previous overlay frame
      ctx.clearRect(0, 0, clientWidth, clientHeight);

      // Prepare offscreen canvas for blurred rendition
      if (!offscreenCanvasRef.current) {
        offscreenCanvasRef.current = document.createElement('canvas');
      }
      const offscreen = offscreenCanvasRef.current;
      // Downscale offscreen buffer for fast blur rendering
      const blurDownscale = 0.5;
      const offW = Math.max(64, Math.floor(renderWidth * blurDownscale));
      const offH = Math.max(64, Math.floor(renderHeight * blurDownscale));

      if (offscreen.width !== offW || offscreen.height !== offH) {
        offscreen.width = offW;
        offscreen.height = offH;
      }

      const offCtx = offscreen.getContext('2d');
      if (offCtx) {
        offCtx.save();
        offCtx.filter = `blur(${Math.max(8, blurStrength * blurDownscale)}px)`;
        offCtx.drawImage(video, 0, 0, offW, offH);
        offCtx.restore();

        // Draw blurred regions for each bounding box
        ctx.save();
        for (const box of blurBoxes) {
          const rawW = box.x2 - box.x1;
          const rawH = box.y2 - box.y1;

          // Asfar specification: +5% safety margin padding
          const padX = rawW * 0.05;
          const padY = rawH * 0.05;

          const bx1 = Math.max(0, box.x1 - padX);
          const by1 = Math.max(0, box.y1 - padY);
          const bx2 = Math.min(videoWidth, box.x2 + padX);
          const by2 = Math.min(videoHeight, box.y2 + padY);

          const destX = offsetX + bx1 * scaleX;
          const destY = offsetY + by1 * scaleY;
          const destW = (bx2 - bx1) * scaleX;
          const destH = (by2 - by1) * scaleY;

          if (destW > 0 && destH > 0) {
            // Map to source offscreen coordinates
            const srcX = (bx1 / videoWidth) * offW;
            const srcY = (by1 / videoHeight) * offH;
            const srcW = ((bx2 - bx1) / videoWidth) * offW;
            const srcH = ((by2 - by1) / videoHeight) * offH;

            // Clip and draw blurred patch
            ctx.save();
            ctx.beginPath();
            ctx.rect(destX, destY, destW, destH);
            ctx.clip();
            ctx.drawImage(offscreen, srcX, srcY, srcW, srcH, destX, destY, destW, destH);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      animFrameIdRef.current = requestAnimationFrame(render);
    };

    animFrameIdRef.current = requestAnimationFrame(render);

    return () => {
      isRunning = false;
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [videoRef, blurBoxes, blurStrength, enabled]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 z-10 h-full w-full object-contain ${className}`}
    />
  );
}
