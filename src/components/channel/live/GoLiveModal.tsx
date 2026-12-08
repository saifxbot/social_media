'use client';

import { useState, useRef, useEffect } from 'react';
import { X, Video, VideoOff, Mic, MicOff, Radio, Square, Users, Clock, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LiveChat } from './LiveChat';
import { useDialogs } from '@/hooks/useDialogs';
import { waitForLiveConnection } from '@/lib/live/connection';

type StreamPhase = 'setup' | 'connecting' | 'live' | 'ended' | 'error';

interface GoLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  channelHandle: string;
  onStreamStarted?: () => void;
  onStreamEnded?: () => void;
}

export function GoLiveModal({ isOpen, onClose, channelHandle, onStreamStarted, onStreamEnded }: GoLiveModalProps) {
  const t = useTranslations('channels');
  const tVideos = useTranslations('videos');
  const tCommon = useTranslations('common');
  const { confirm } = useDialogs();
  // Stream state
  const [phase, setPhase] = useState<StreamPhase>('setup');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE' | 'UNLISTED'>('PUBLIC');
  const [errorMessage, setErrorMessage] = useState('');

  // Media state
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [isMicOn, setIsMicOn] = useState(true);
  const [mediaError, setMediaError] = useState('');

  // Stream info
  const [viewerCount, setViewerCount] = useState(0);
  const [peakViewers, setPeakViewers] = useState(0);
  const [duration, setDuration] = useState(0);
  const [postId, setPostId] = useState<number | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const viewerPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionRef = useRef<string | null>(null);
  const attemptRef = useRef(0);
  const startingRef = useRef(false);
  const mediaAttemptRef = useRef(0);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const audioSenderRef = useRef<RTCRtpSender | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const releaseConnection = () => {
    if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
    disconnectTimerRef.current = null;
    setIsReconnecting(false);
    const pc = peerConnectionRef.current;
    peerConnectionRef.current = null;
    videoSenderRef.current = null;
    audioSenderRef.current = null;
    pc?.close();
    if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
    if (viewerPollRef.current) clearInterval(viewerPollRef.current);
    durationIntervalRef.current = null;
    viewerPollRef.current = null;
  };

  const endSession = async () => {
    const id = sessionRef.current;
    sessionRef.current = null;
    if (!id) return;
    try {
      const res = await fetch('/api/live/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ streamId: id }),
        keepalive: true,
      });
      if (!res.ok) console.error('Failed to end live session:', res.status);
    } catch (error) {
      console.error('Failed to end live session:', error);
    }
  };

  // Initialize camera preview when modal opens
  useEffect(() => {
    if (isOpen && phase === 'setup') {
      initMediaPreview();
    }

    if (!isOpen) cleanupAll();
    return () => {
      attemptRef.current += 1;
      mediaAttemptRef.current += 1;
      releaseConnection();
      void endSession();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    };
  }, [isOpen]);

  const initMediaPreview = async () => {
    const mediaAttempt = ++mediaAttemptRef.current;
    setMediaError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      if (!videoRef.current || mediaAttempt !== mediaAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      if (mediaAttempt !== mediaAttemptRef.current) return;
      console.error('Media access error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMediaError(t('mediaAccessRequired'));
      } else if (err.name === 'NotFoundError') {
        setMediaError(t('noCameraOrMic'));
      } else {
        setMediaError(t('failedToAccessMedia', { message: err.message }));
      }
    }
  };

  const syncPreviewVideo = () => {
    if (videoRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  };

  /** Stop device capture so the browser sharing indicator clears (enabled=false is not enough). */
  const stopTrackKind = async (kind: 'audio' | 'video') => {
    const stream = mediaStreamRef.current;
    if (!stream) return;
    for (const track of stream.getTracks().filter((t) => t.kind === kind)) {
      stream.removeTrack(track);
      track.stop();
    }
    const sender = kind === 'video' ? videoSenderRef.current : audioSenderRef.current;
    if (sender) await sender.replaceTrack(null);
    if (kind === 'video') syncPreviewVideo();
  };

  const startTrackKind = async (kind: 'audio' | 'video') => {
    const media = await navigator.mediaDevices.getUserMedia(
      kind === 'video' ? { video: true, audio: false } : { video: false, audio: true },
    );
    const track = kind === 'video' ? media.getVideoTracks()[0] : media.getAudioTracks()[0];
    if (!track) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    media.getTracks().forEach((t) => {
      if (t !== track) t.stop();
    });

    if (!mediaStreamRef.current) mediaStreamRef.current = new MediaStream();
    mediaStreamRef.current.addTrack(track);
    if (kind === 'video') syncPreviewVideo();

    const senderRef = kind === 'video' ? videoSenderRef : audioSenderRef;
    if (senderRef.current) {
      await senderRef.current.replaceTrack(track);
    } else if (peerConnectionRef.current) {
      senderRef.current = peerConnectionRef.current.addTrack(track, mediaStreamRef.current);
    }
  };

  const toggleCamera = async () => {
    try {
      if (isCameraOn) {
        await stopTrackKind('video');
        setIsCameraOn(false);
      } else {
        await startTrackKind('video');
        setIsCameraOn(true);
        setMediaError('');
      }
    } catch (err: any) {
      console.error('Camera toggle error:', err);
      setMediaError(t('failedToAccessMedia', { message: err?.message || String(err) }));
    }
  };

  const toggleMic = async () => {
    try {
      if (isMicOn) {
        await stopTrackKind('audio');
        setIsMicOn(false);
      } else {
        await startTrackKind('audio');
        setIsMicOn(true);
        setMediaError('');
      }
    } catch (err: any) {
      console.error('Mic toggle error:', err);
      setMediaError(t('failedToAccessMedia', { message: err?.message || String(err) }));
    }
  };

  const startStream = async () => {
    if (!title.trim() || startingRef.current) return;
    const liveTracks = mediaStreamRef.current?.getTracks().filter((t) => t.readyState === 'live') ?? [];
    if (liveTracks.length === 0) {
      setMediaError(t('needCameraOrMicToGoLive'));
      return;
    }
    startingRef.current = true;
    const attempt = ++attemptRef.current;
    setPhase('connecting');
    setErrorMessage('');

    try {
      // 1. Create the stream via API
      const res = await fetch('/api/live/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), description: description.trim(), visibility }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || data.errorMessage || t('failedToStartStream'));
      }

      if (attempt !== attemptRef.current) {
        await fetch('/api/live/stop', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ streamId: data.streamId }), keepalive: true,
        });
        return;
      }
      sessionRef.current = data.streamId;

      setPostId(data.postId);
      const { webrtcUrl } = data;

      // 2. WebRTC → OME. Prefer UDP host candidates; TURN is opt-in via env (local Docker TURN is unreliable).
      const iceServers: RTCIceServer[] = data.iceServers ?? [{ urls: 'stun:stun.l.google.com:19302' }];
      const turnUrl = process.env.NEXT_PUBLIC_OME_TURN_URL;
      if (!data.iceServers && turnUrl) {
        iceServers.push({
          urls: turnUrl,
          username: process.env.NEXT_PUBLIC_OME_TURN_USERNAME || 'ome',
          credential: process.env.NEXT_PUBLIC_OME_TURN_CREDENTIAL || 'airen',
        });
      }
      const pc = new RTCPeerConnection({
        iceServers,
        bundlePolicy: 'max-bundle',
      });
      peerConnectionRef.current = pc;
      videoSenderRef.current = null;
      audioSenderRef.current = null;

      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, mediaStreamRef.current!);
          if (track.kind === 'video') videoSenderRef.current = sender;
          else if (track.kind === 'audio') audioSenderRef.current = sender;
        });
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') {
          resolve();
          return;
        }
        const checkState = () => {
          if (pc.iceGatheringState === 'complete') {
            pc.removeEventListener('icegatheringstatechange', checkState);
            resolve();
          }
        };
        pc.addEventListener('icegatheringstatechange', checkState);
        setTimeout(() => {
          pc.removeEventListener('icegatheringstatechange', checkState);
          resolve();
        }, 5000);
      });

      if (attempt !== attemptRef.current) return;
      // transport=udp: OME advertises UDP IceCandidates. tcp forces broken local TURN.
      const whipTransport = process.env.NEXT_PUBLIC_OME_WHIP_TRANSPORT || 'udp';
      const whipUrl =
        webrtcUrl.replace(/^ws(s)?:\/\//, 'http$1://') +
        `?direction=whip&transport=${whipTransport}`;
      const sdpOffer = pc.localDescription!.sdp;
      const signalingRes = await fetch(whipUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: sdpOffer,
      });

      if (!signalingRes.ok) {
        const errText = await signalingRes.text();
        throw new Error(`OvenMediaEngine signaling failed (${signalingRes.status}): ${errText}`);
      }

      const answerSdp = await signalingRes.text();
      const answerCandidates = answerSdp.split('\n').filter((l) => l.startsWith('a=candidate'));
      if (answerCandidates.length === 0) {
        throw new Error(t('failedToConnectStream'));
      }
      if (attempt !== attemptRef.current) return;
      await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: answerSdp }));

      try {
        await waitForLiveConnection(pc);
      } catch {
        throw new Error(t('failedToConnectStream'));
      }
      if (attempt !== attemptRef.current) return;

      const failConnection = () => {
        if (peerConnectionRef.current !== pc) return;
        releaseConnection();
        void endSession();
        setErrorMessage(t('connectionToServerLost'));
        setPhase('error');
        onStreamEnded?.();
      };

      pc.addEventListener('connectionstatechange', () => {
        if (peerConnectionRef.current !== pc) return;
        if (pc.connectionState === 'connected') {
          if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = null;
          setIsReconnecting(false);
        } else if (pc.connectionState === 'disconnected') {
          setIsReconnecting(true);
          if (!disconnectTimerRef.current) disconnectTimerRef.current = setTimeout(failConnection, 15000);
        } else if (pc.connectionState === 'failed') failConnection();
      });

      // 3. Mark LIVE (in case OME webhook hasn't fired yet)
      const liveRes = await fetch('/api/live/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'streamCreated',
          streamName: data.streamKey,
        }),
      });
      if (attempt !== attemptRef.current || peerConnectionRef.current !== pc) return;
      if (!liveRes.ok) throw new Error(t('failedToStartStream'));
      if (pc.connectionState !== 'connected') {
        throw new Error(t('connectionToServerLost'));
      }

      // 4. Start timers
      const startTime = new Date();
      setPhase('live');
      onStreamStarted?.();

      durationIntervalRef.current = setInterval(() => {
        setDuration(Math.floor((Date.now() - startTime.getTime()) / 1000));
      }, 1000);

      viewerPollRef.current = setInterval(async () => {
        try {
          const activeRes = await fetch(`/api/live/active?channelHandle=${channelHandle}`);
          const activeData = await activeRes.json();
          if (activeData.isLive && activeData.stream) {
            setViewerCount(activeData.stream.viewerCount);
            setPeakViewers((prev) => Math.max(prev, activeData.stream.viewerCount));
          }
        } catch {
          // Ignore polling errors
        }
      }, 10000);
    } catch (err: any) {
      if (attempt !== attemptRef.current) return;
      releaseConnection();
      await endSession();
      console.error('Failed to start stream:', err);
      setErrorMessage(err.message || t('failedToConnectStream'));
      setPhase('error');
    } finally {
      startingRef.current = false;
    }
  };

  const stopStream = async () => {
    attemptRef.current += 1;
    releaseConnection();
    await endSession();
    setPhase('ended');
    onStreamEnded?.();
  };

  const cleanupStreamOnly = () => {
    attemptRef.current += 1;
    releaseConnection();
    void endSession();
    // Reset stream-specific states
    setPostId(null);
    setViewerCount(0);
    setPeakViewers(0);
    setDuration(0);
    setErrorMessage('');
  };

  const cleanupAll = () => {
    attemptRef.current += 1;
    mediaAttemptRef.current += 1;
    releaseConnection();
    void endSession();
    // Stop media stream
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    // Reset state
    setPhase('setup');
    setTitle('');
    setDescription('');
    setErrorMessage('');
    setMediaError('');
    setIsCameraOn(true);
    setIsMicOn(true);
    setPostId(null);
    setViewerCount(0);
    setPeakViewers(0);
    setDuration(0);
  };

  const handleClose = () => {
    if (phase === 'live') {
      confirm({
        title: t('endLiveStreamTitle'),
        message: t('endLiveStreamMessage'),
        onConfirm: async () => {
          await stopStream();
          cleanupAll();
          onClose();
        },
      });
      return;
    }
    cleanupAll();
    onClose();
  };

  const formatDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div
        className={`relative flex h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl transition-all duration-300 ${
          phase === 'live' ? 'max-w-6xl' : 'max-w-5xl'
        }`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
              <Radio className="h-5 w-5 text-red-500" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {phase === 'setup' && t('goLive')}
                {phase === 'connecting' && t('goLiveConnecting')}
                {phase === 'live' && t('youAreLive')}
                {phase === 'ended' && t('streamEnded')}
                {phase === 'error' && t('streamError')}
              </h2>
              {phase === 'live' && <p className="text-xs text-muted-foreground">{title}</p>}
            </div>
          </div>
          <button
            onClick={handleClose}
            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Video Preview */}
          <div className="relative flex flex-1 items-center justify-center bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${!isCameraOn ? 'hidden' : ''}`}
            />
            {!isCameraOn && (
              <div className="flex flex-col items-center gap-3 text-white/60">
                <VideoOff className="h-16 w-16" />
                <p className="text-sm font-medium">{t('cameraOff')}</p>
              </div>
            )}

            {/* Live badge + duration */}
            {phase === 'live' && (
              <div className="absolute left-4 top-4 flex items-center gap-3">
                <span className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                  {isReconnecting ? t('connectingToServer') : t('liveBadge')}
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDuration(duration)}
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  <Users className="h-3.5 w-3.5" />
                  {viewerCount}
                </span>
              </div>
            )}

            {/* Media controls overlay */}
            {(phase === 'setup' || phase === 'live') && !mediaError && (
              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2">
                <button
                  onClick={toggleCamera}
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-all ${
                    isCameraOn
                      ? 'bg-white/20 text-white backdrop-blur-sm hover:bg-white/30'
                      : 'bg-red-500 text-white hover:bg-red-600'
                  }`}>
                  {isCameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>
                <button
                  onClick={toggleMic}
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-all ${
                    isMicOn
                      ? 'bg-white/20 text-white backdrop-blur-sm hover:bg-white/30'
                      : 'bg-red-500 text-white hover:bg-red-600'
                  }`}>
                  {isMicOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>
                {phase === 'live' && (
                  <button
                    onClick={stopStream}
                    className="flex h-12 items-center gap-2 rounded-full bg-red-600 px-5 text-sm font-semibold text-white transition-all hover:bg-red-700">
                    <Square className="h-4 w-4" />
                    {t('endStream')}
                  </button>
                )}
              </div>
            )}

            {/* Media error */}
            {mediaError && (
              <div className="flex flex-col items-center gap-4 px-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/20">
                  <AlertCircle className="h-8 w-8 text-red-400" />
                </div>
                <p className="max-w-md text-sm text-white/80">{mediaError}</p>
                <button
                  onClick={initMediaPreview}
                  className="rounded-lg bg-white/20 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/30">
                  {tCommon('tryAgain')}
                </button>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div
            className={`flex flex-col border-l border-border/60 bg-slate-50/50 transition-all duration-300 ${
              phase === 'live' ? 'w-96' : 'w-80'
            }`}>
            {phase === 'setup' && (
              <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('streamTitleLabel')}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('streamTitlePlaceholder')}
                    maxLength={150}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <span className="mt-1 block text-end text-[10px] text-muted-foreground">{title.length}/150</span>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('streamDescriptionLabel')}
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('streamDescriptionPlaceholder')}
                    maxLength={300}
                    rows={3}
                    className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <span className="mt-1 block text-end text-[10px] text-muted-foreground">
                    {description.length}/300
                  </span>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('visibilityLabel')}
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as any)}
                    className="w-full appearance-none rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
                    <option value="PUBLIC">{tVideos('visibilityPublic')}</option>
                    <option value="UNLISTED">{tVideos('visibilityUnlisted')}</option>
                    <option value="PRIVATE">{tVideos('visibilityPrivate')}</option>
                  </select>
                </div>

                <div className="mt-auto pt-4">
                  <button
                    onClick={startStream}
                    disabled={!title.trim() || !!mediaError || (!isCameraOn && !isMicOn)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/25 transition-all hover:bg-red-700 hover:shadow-red-700/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none">
                    <Radio className="h-4 w-4" />
                    {t('goLive')}
                  </button>
                </div>
              </div>
            )}

            {phase === 'connecting' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-5">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                <p className="text-sm font-medium text-muted-foreground">{t('connectingToServer')}</p>
              </div>
            )}

            {phase === 'live' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {/* Compact Stats Header */}
                <div className="border-b border-border/60 bg-muted/40 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <span>{t('liveStats')}</span>
                    <span className="flex items-center gap-1 font-bold text-red-500">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                      {t('watchingCount', { count: viewerCount })}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg border border-border/40 bg-card p-2">
                      <p className="text-base font-bold text-foreground">{formatDuration(duration)}</p>
                      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{t('duration')}</p>
                    </div>
                    <div className="rounded-lg border border-border/40 bg-card p-2">
                      <p className="text-base font-bold text-foreground">{peakViewers}</p>
                      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{t('peakViewers')}</p>
                    </div>
                  </div>
                </div>

                {/* Chat Section */}
                <div className="flex-1 overflow-hidden">
                  {postId ? (
                    <LiveChat postId={postId} />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-muted/10 text-xs text-muted-foreground">
                      {t('connectingToChat')}
                    </div>
                  )}
                </div>

                {/* Bottom End Stream Control */}
                <div className="border-t border-border/60 bg-card p-4">
                  <button
                    onClick={stopStream}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 py-3 text-sm font-bold text-red-500 transition-all hover:bg-red-500/20">
                    <Square className="h-4 w-4" />
                    {t('endStream')}
                  </button>
                </div>
              </div>
            )}

            {phase === 'ended' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 p-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10">
                  <Video className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-bold text-foreground">{t('streamEnded')}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t('streamEndedSummary')}</p>
                </div>
                <div className="w-full space-y-3">
                  <div className="flex items-center justify-between rounded-lg border border-border/50 bg-card px-4 py-3 shadow-sm">
                    <span className="text-sm text-muted-foreground">{t('duration')}</span>
                    <span className="text-sm font-semibold text-foreground">{formatDuration(duration)}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border/50 bg-card px-4 py-3 shadow-sm">
                    <span className="text-sm text-muted-foreground">{t('peakViewers')}</span>
                    <span className="text-sm font-semibold text-foreground">{peakViewers}</span>
                  </div>
                </div>
                <button
                  onClick={handleClose}
                  className="mt-2 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white transition-colors hover:bg-primary/90">
                  {tCommon('done')}
                </button>
              </div>
            )}

            {phase === 'error' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 p-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
                  <AlertCircle className="h-8 w-8 text-red-500" />
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-bold text-foreground">{t('connectionError')}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{errorMessage}</p>
                </div>
                <div className="flex w-full gap-3">
                  <button
                    onClick={() => {
                      cleanupStreamOnly();
                      setPhase('setup');
                    }}
                    className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-white transition-colors hover:bg-primary/90">
                    {tCommon('tryAgain')}
                  </button>
                  <button
                    onClick={handleClose}
                    className="flex-1 rounded-xl border border-border py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                    {tCommon('close')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
