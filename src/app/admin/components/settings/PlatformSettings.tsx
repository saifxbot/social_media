import { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Flag, History, RefreshCw } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';
import { SafetySettings } from './SafetySettings';

interface PlatformSettingsProps {
  userRole: StaffRole;
}

export function PlatformSettings({ userRole }: PlatformSettingsProps) {
  const [settings, setSettings] = useState<any[]>([]);
  const [featureFlags, setFeatureFlags] = useState<any[]>([]);
  const [changeLogs, setChangeLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editReason, setEditReason] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/settings');
      const json = await res.json();
      if (res.ok) {
        setSettings(json.settings || []);
        setFeatureFlags(json.featureFlags || []);
        setChangeLogs(json.changeLogs || []);
      }
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSaveSetting = async (key: string, category: string) => {
    if (!editReason.trim()) {
      setStatusMessage('Error: Policy reason is mandatory for setting modification (SET-004).');
      return;
    }

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: editValue, category, reason: editReason }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Successfully updated setting ${key}. Change logged.`);
        setEditingKey(null);
        setEditReason('');
        fetchSettings();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    }
  };

  const handleToggleFeatureFlag = async (key: string, currentEnabled: boolean) => {
    const reason = prompt(`Enter reason for toggling feature flag ${key}:`);
    if (!reason) return;

    try {
      const res = await fetch('/api/admin/feature-flags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, isEnabled: !currentEnabled, reason }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Toggled feature flag ${key} to ${!currentEnabled}.`);
        fetchSettings();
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
            <SettingsIcon className="h-5 w-5 text-emerald-400" />
            Platform Settings & Feature Flags (Screen 12)
          </h2>
          <p className="text-xs text-gray-400">Non-developer operational limit configuration, feature deployment controls, and audit change history</p>
        </div>
        <button
          onClick={fetchSettings}
          className="p-2 rounded-lg bg-[#161616] border border-gray-800 text-gray-300 hover:text-white"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* Feature Flags Grid */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Flag className="h-4 w-4 text-emerald-400" />
          Controlled Feature Flags (SET-003)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featureFlags.map((flag) => (
            <div key={flag.key} className="rounded-lg border border-gray-800 bg-[#161616] p-4 flex items-center justify-between">
              <div>
                <p className="font-bold text-white text-xs">{flag.key}</p>
                <p className="text-[11px] text-gray-400 mt-0.5">{flag.description || 'No description'}</p>
              </div>
              <button
                onClick={() => handleToggleFeatureFlag(flag.key, flag.isEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  flag.isEnabled ? 'bg-emerald-600' : 'bg-gray-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    flag.isEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Platform Settings Table */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-800">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-emerald-400" />
            Platform Configuration Limits (SET-001, SET-002)
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-gray-400 font-semibold border-b border-gray-800">
              <tr>
                <th className="px-4 py-3">Setting Key</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Current Value</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {settings.map((set) => (
                <tr key={set.key} className="hover:bg-[#161616]/60 transition">
                  <td className="px-4 py-3 font-mono font-bold text-emerald-400">{set.key}</td>
                  <td className="px-4 py-3 text-gray-400">{set.category}</td>
                  <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{set.description || '-'}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-white">
                    {editingKey === set.key ? (
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="rounded border border-emerald-500 bg-[#181818] px-2 py-1 text-xs text-white focus:outline-none"
                      />
                    ) : (
                      set.value
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editingKey === set.key ? (
                      <div className="flex items-center justify-end gap-2">
                        <input
                          type="text"
                          placeholder="Reason required"
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          className="rounded border border-gray-700 bg-[#181818] px-2 py-1 text-[11px] text-white focus:outline-none"
                        />
                        <button
                          onClick={() => handleSaveSetting(set.key, set.category)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingKey(null)}
                          className="px-2.5 py-1 bg-gray-800 text-gray-400 rounded text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingKey(set.key);
                          setEditValue(set.value);
                          setEditReason('');
                        }}
                        className="px-3 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs font-semibold"
                      >
                        Modify Value
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
        <SafetySettings />
      </div>

      {/* Change History Logs */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <History className="h-4 w-4 text-emerald-400" />
          Settings Audit History Log (SET-004)
        </h3>

        <div className="space-y-2">
          {changeLogs.length > 0 ? (
            changeLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs flex items-center justify-between">
                <div>
                  <p className="font-mono text-emerald-400 font-bold">{log.settingKey}</p>
                  <p className="text-gray-400 text-[11px] mt-0.5">
                    Reason: {log.reason} | By Admin: <span className="font-mono text-gray-300">{log.adminId}</span>
                  </p>
                </div>
                <div className="text-right font-mono text-[11px]">
                  <span className="text-red-400 line-through mr-2">{log.previousValue || 'null'}</span>
                  <span className="text-emerald-400 font-bold">&rarr; {log.newValue}</span>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-gray-500 text-center py-4">No setting change logs recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
