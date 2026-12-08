'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Stat } from '../components/Stat';
import { useToast } from '@/hooks/useToast';
import { CheckCircle2, XCircle, Loader2, Clock } from 'lucide-react';

type JobFile = {
  id: string;
  originalName: string;
  status: string;
  error?: string | null;
  uploadProgress?: number | null;
  bytesUploaded?: number | null;
};

type ImportJob = {
  id: string;
  status: string;
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  pendingFiles: number;
  files: JobFile[];
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

function FileStatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'done':
      return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    case 'failed':
      return <XCircle className="h-4 w-4 text-red-600" />;
    case 'uploading':
      return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
    case 'queued':
      return <Clock className="h-4 w-4 text-gray-400" />;
    default:
      return <Clock className="h-4 w-4 text-gray-400" />;
  }
}

function FileRow({ file }: { file: JobFile }) {
  const progress = file.uploadProgress ?? 0;
  const isUploading = file.status === 'uploading';
  const showProgress = isUploading && progress > 0;

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <FileStatusIcon status={file.status} />
          <span className="truncate text-sm font-medium">{file.originalName}</span>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {isUploading && (
            <span className="text-xs text-muted-foreground">
              {file.bytesUploaded ? formatBytes(file.bytesUploaded) : ''}
            </span>
          )}
          <span className="min-w-[70px] text-right text-xs font-medium capitalize">
            {file.status === 'uploading' && progress > 0 ? `${progress}%` : file.status}
          </span>
        </div>
      </div>

      {showProgress && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-2 rounded-full bg-blue-600 transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {file.error && <div className="rounded bg-red-50 p-2 text-xs text-red-600">{file.error}</div>}
    </div>
  );
}

export default function ImportJobPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [job, setJob] = useState<ImportJob | null>(null);
  const [loading, setLoading] = useState(true);

  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const fetchJob = async () => {
    try {
      const res = await fetch(`/api/import/jobs/${params.jobId}`, {
        cache: 'no-store',
      });

      if (res.status === 404) {
        router.replace('/404');
        return;
      }

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to load import job');
      }

      const data = await res.json();
      setJob(data);

      // stop polling when finished
      if (['completed', 'failed', 'cancelled'].includes(data.status)) {
        stopPolling();
      }
    } catch (err: any) {
      console.error(err);
      showToast({ type: 'error', title: 'Unable to load import job' });
      stopPolling();
    } finally {
      setLoading(false);
    }
  };

  const startPolling = () => {
    if (pollRef.current) return;
    pollRef.current = setInterval(fetchJob, 2000); // Poll every 2 seconds for smoother updates
  };

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    fetchJob();
    startPolling();

    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <div className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin" />
          <h1 className="text-xl font-semibold">Loading import job…</h1>
        </div>
      </div>
    );
  }

  if (!job) return null;

  const overallProgress = job.totalFiles > 0 ? Math.round((job.completedFiles / job.totalFiles) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-10">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">Import Progress</h1>
          <p className="text-sm text-muted-foreground">
            {job.status === 'processing' && `${overallProgress}% complete`}
            {job.status === 'completed' && 'Import completed successfully'}
            {job.status === 'failed' && 'Import completed with errors'}
            {job.status === 'queued' && 'Import queued'}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm font-medium capitalize ${
            job.status === 'completed'
              ? 'bg-green-100 text-green-800'
              : job.status === 'failed'
              ? 'bg-red-100 text-red-800'
              : job.status === 'processing'
              ? 'bg-blue-100 text-blue-800'
              : 'bg-muted text-foreground'
          }`}>
          {job.status}
        </span>
      </div>

      {/* Overall Progress Bar */}
      {job.status === 'processing' && (
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Overall Progress</span>
            <span>{overallProgress}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-3 rounded-full bg-blue-600 transition-all duration-500 ease-out"
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label="Total" value={job.totalFiles} />
        <Stat label="Done" value={job.completedFiles} />
        <Stat label="Failed" value={job.failedFiles} />
        <Stat label="Pending" value={job.pendingFiles} />
      </div>

      {/* Files List */}
      <div className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Files ({job.files.length})</h2>
        {job.files.map((file) => (
          <FileRow key={file.id} file={file} />
        ))}
      </div>
    </div>
  );
}
