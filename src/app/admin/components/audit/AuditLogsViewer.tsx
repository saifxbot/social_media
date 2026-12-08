import { useState, useEffect } from 'react';
import { FileCheck2, Download, Search, RefreshCw, ShieldCheck, Lock } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

interface AuditLogsViewerProps {
  userRole: StaffRole;
}

export function AuditLogsViewer({ userRole }: AuditLogsViewerProps) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (actionFilter) queryParams.set('action', actionFilter);
      if (targetTypeFilter) queryParams.set('targetType', targetTypeFilter);

      const res = await fetch(`/api/admin/audit-logs?${queryParams.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setLogs(json.logs || []);
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
  }, [actionFilter, targetTypeFilter]);

  const handleExportCsv = async () => {
    try {
      window.open('/api/admin/audit-logs?format=csv', '_blank');
      setStatusMessage('Export request initiated. Audit record logged for export.');
    } catch (err: any) {
      setStatusMessage(`Export failed: ${err.message}`);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-emerald-400" />
            Append-Only Audit Logs & Export (Screen 13)
          </h2>
          <p className="text-xs text-gray-400">Tamper-resistant audit history of every privileged administrative read, write, export, and status change</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-2 shadow"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            onClick={fetchAuditLogs}
            className="p-2 rounded-lg bg-[#161616] border border-gray-800 text-gray-300 hover:text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-500" />
          <input
            type="text"
            placeholder="Filter by action code (e.g. SUSPEND_USER, BAN, REMOVE)..."
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full rounded-lg border border-gray-800 bg-[#141414] pl-9 pr-4 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <select
          value={targetTypeFilter}
          onChange={(e) => setTargetTypeFilter(e.target.value)}
          className="rounded-lg border border-gray-800 bg-[#141414] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
        >
          <option value="">All Target Types</option>
          <option value="USER">USER</option>
          <option value="VIDEO">VIDEO</option>
          <option value="POST">POST</option>
          <option value="COMMENT">COMMENT</option>
          <option value="ADMIN">ADMIN</option>
          <option value="PLATFORM_SETTING">PLATFORM_SETTING</option>
        </select>
      </div>

      {/* Audit Logs Table */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-gray-400 font-semibold border-b border-gray-800">
              <tr>
                <th className="px-4 py-3">Timestamp (UTC)</th>
                <th className="px-4 py-3">Admin ID</th>
                <th className="px-4 py-3">Action Code</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Policy Reason</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3 text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#161616]/60 transition">
                    <td className="px-4 py-3 font-mono text-[11px] text-gray-400">
                      {new Date(log.createdAt).toISOString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-400 font-semibold">{log.adminId}</td>
                    <td className="px-4 py-3 font-bold text-white">{log.action}</td>
                    <td className="px-4 py-3 font-mono text-gray-300">
                      {log.targetType}:{log.targetId}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-gray-400">{log.reason || '-'}</td>
                    <td className="px-4 py-3 font-mono text-gray-500 text-[11px]">{log.ipAddress || '127.0.0.1'}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.outcome === 'SUCCESS' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-red-950 text-red-400 border border-red-800'
                      }`}>
                        {log.outcome}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No matching append-only audit records found.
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
