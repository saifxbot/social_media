import { useState, useEffect } from 'react';
import { Video, RefreshCw, Play, AlertCircle, CheckCircle2, XCircle, HardDrive } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

interface MediaOperationsProps {
  userRole: StaffRole;
}

export function MediaOperations({ userRole }: MediaOperationsProps) {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchMediaJobs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/media');
      const json = await res.json();
      if (res.ok) {
        setJobs(json.mediaJobs || []);
      }
    } catch (err) {
      console.error('Failed to fetch media jobs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMediaJobs();
  }, []);

  const handleJobAction = async (jobId: number, action: 'RETRY' | 'CANCEL') => {
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/media/${jobId}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Successfully executed ${action} on media job #${jobId}`);
        fetchMediaJobs();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Video className="h-5 w-5 text-sky-400" />
            Media Operations & Job Inspector (Screen 10)
          </h2>
          <p className="text-xs text-gray-400">Monitor video transcoding pipeline, inspect failure reasons, and retry or cancel jobs</p>
        </div>
        <button
          onClick={fetchMediaJobs}
          className="p-2 rounded-lg bg-[#161616] border border-gray-800 text-gray-300 hover:text-white"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-950/40 p-3 text-xs text-sky-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* Media Jobs List */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-gray-400 font-semibold border-b border-gray-800">
              <tr>
                <th className="px-4 py-3">Job ID</th>
                <th className="px-4 py-3">Video Title</th>
                <th className="px-4 py-3">Uploader</th>
                <th className="px-4 py-3">Quality</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Processing Status</th>
                <th className="px-4 py-3">Failure Reason</th>
                <th className="px-4 py-3">Created At</th>
                <th className="px-4 py-3 text-right">Operator Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {jobs.length > 0 ? (
                jobs.map((job) => (
                  <tr key={job.jobId} className="hover:bg-[#161616]/60 transition">
                    <td className="px-4 py-3 font-mono text-sky-400">#{job.jobId}</td>
                    <td className="px-4 py-3 font-medium text-white max-w-xs truncate">{job.videoTitle}</td>
                    <td className="px-4 py-3 text-gray-400">{job.uploader}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-300">{job.quality}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-400">
                      {job.sizeBytes ? `${Math.round(job.sizeBytes / 1024)} KB` : 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                        job.status === 'READY' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' :
                        job.status === 'FAILED' ? 'bg-red-950 text-red-400 border border-red-800' :
                        job.status === 'PROCESSING' ? 'bg-sky-950 text-sky-400 border border-sky-800 animate-pulse' :
                        'bg-gray-800 text-gray-300'
                      }`}>
                        {job.status === 'READY' && <CheckCircle2 className="h-3 w-3" />}
                        {job.status === 'FAILED' && <XCircle className="h-3 w-3" />}
                        {job.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-[14rem]">
                      {job.status === 'FAILED' && job.failureReason ? (
                        <span
                          className="inline-flex items-start gap-1 text-[11px] text-red-300/90"
                          title={job.failureReason}
                        >
                          <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
                          <span className="line-clamp-2 break-words">{job.failureReason}</span>
                        </span>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-400 font-mono text-[11px]">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {job.status === 'FAILED' && (
                          <button
                            onClick={() => handleJobAction(job.jobId, 'RETRY')}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
                          >
                            Retry Job
                          </button>
                        )}
                        {(job.status === 'PENDING' || job.status === 'PROCESSING') && (
                          <button
                            onClick={() => handleJobAction(job.jobId, 'CANCEL')}
                            className="px-2.5 py-1 bg-red-800 hover:bg-red-700 text-white rounded text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No active or failed media transcoding jobs recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
