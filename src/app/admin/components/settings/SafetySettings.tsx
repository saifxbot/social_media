'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Save, RefreshCw } from 'lucide-react';

export function SafetySettings() {
  const [blockedWords, setBlockedWords] = useState<string[]>([]);
  const [newWord, setNewWord] = useState('');
  const [spamSensitivity, setSpamSensitivity] = useState(70);
  const [rateLimitComments, setRateLimitComments] = useState(10);
  const [rateLimitPosts, setRateLimitPosts] = useState(5);
  const [autoHideOnReports, setAutoHideOnReports] = useState(true);
  const [autoHideReportsThreshold, setAutoHideReportsThreshold] = useState(10);
  const [autoBanOnViolations, setAutoBanOnViolations] = useState(false);
  const [autoBanViolationsThreshold, setAutoBanViolationsThreshold] = useState(5);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/safety');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load');
      setBlockedWords(json.blockedWords || []);
      setSpamSensitivity(json.spamSensitivity ?? 70);
      setRateLimitComments(json.rateLimitComments ?? 10);
      setRateLimitPosts(json.rateLimitPosts ?? 5);
      setAutoHideOnReports(json.autoHideOnReports !== false);
      setAutoHideReportsThreshold(json.autoHideReportsThreshold ?? 10);
      setAutoBanOnViolations(Boolean(json.autoBanOnViolations));
      setAutoBanViolationsThreshold(json.autoBanViolationsThreshold ?? 5);
    } catch (err: any) {
      setMessage(err.message || 'Failed to load safety settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const addBlockedWord = () => {
    const w = newWord.trim().toLowerCase();
    if (!w || blockedWords.includes(w)) return;
    setBlockedWords([...blockedWords, w]);
    setNewWord('');
  };

  const handleSave = async () => {
    const reason = window.prompt('Reason for this safety settings change (required):');
    if (!reason?.trim()) return;

    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/safety', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: reason.trim(),
          blockedWords,
          spamSensitivity,
          rateLimitComments,
          rateLimitPosts,
          autoHideOnReports,
          autoHideReportsThreshold,
          autoBanOnViolations,
          autoBanViolationsThreshold,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      setMessage('Safety settings saved. Blocked words apply to new content immediately.');
      await load();
    } catch (err: any) {
      setMessage(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="p-6 text-sm text-gray-400">Loading safety settings…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Safety Settings</h2>
          <p className="mt-1 text-xs text-gray-500">
            Blocked words feed auto-moderation. Rate limits update COMMENT/POST rules. Auto-hide runs when a
            target hits the report threshold.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-gray-800 bg-[#161616] p-2 text-gray-300 hover:text-white">
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300">
          {message}
        </div>
      )}

      <div className="rounded-xl border border-gray-800 bg-[#111111]">
        <div className="border-b border-gray-800 p-4">
          <h3 className="text-sm font-semibold text-white">Blocked Words & Phrases</h3>
          <p className="mt-1 text-xs text-gray-500">Matched content is rejected by keyword moderation.</p>
        </div>
        <div className="space-y-3 p-4">
          <div className="flex gap-2">
            <input
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addBlockedWord()}
              placeholder="Add blocked word or phrase..."
              className="flex-1 rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={addBlockedWord}
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs text-white">
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          <div className="flex min-h-[80px] flex-wrap gap-2 rounded-lg border border-gray-800 bg-[#1a1a1a] p-3">
            {blockedWords.length ? (
              blockedWords.map((word) => (
                <div
                  key={word}
                  className="flex items-center gap-2 rounded-lg border border-red-600/30 bg-red-600/20 px-3 py-1.5 text-xs text-red-400">
                  <span>{word}</span>
                  <button
                    type="button"
                    onClick={() => setBlockedWords(blockedWords.filter((w) => w !== word))}
                    className="hover:text-red-200">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-xs text-gray-500">No blocked words yet</p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111111] p-4">
        <h3 className="text-sm font-semibold text-white">Spam Detection Sensitivity</h3>
        <p className="mt-1 text-xs text-gray-500">Stored for ops; used as SPAM_SENSITIVITY platform setting.</p>
        <div className="mt-4 flex items-center justify-between text-xs text-gray-400">
          <span>Low</span>
          <span className="text-white">{spamSensitivity}%</span>
          <span>High</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={spamSensitivity}
          onChange={(e) => setSpamSensitivity(Number(e.target.value))}
          className="mt-2 w-full"
        />
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 space-y-4">
        <h3 className="text-sm font-semibold text-white">Rate Limits (per hour)</h3>
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-gray-300">Comments</span>
            <span className="text-emerald-400">{rateLimitComments}</span>
          </div>
          <input
            type="range"
            min={1}
            max={50}
            value={rateLimitComments}
            onChange={(e) => setRateLimitComments(Number(e.target.value))}
            className="w-full"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-gray-300">Posts</span>
            <span className="text-emerald-400">{rateLimitPosts}</span>
          </div>
          <input
            type="range"
            min={1}
            max={20}
            value={rateLimitPosts}
            onChange={(e) => setRateLimitPosts(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 space-y-3">
        <h3 className="text-sm font-semibold text-white">Auto-Moderation Rules</h3>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-800 bg-[#1a1a1a] p-3">
          <input
            type="checkbox"
            checked={autoHideOnReports}
            onChange={(e) => setAutoHideOnReports(e.target.checked)}
            className="mt-0.5"
          />
          <div className="flex-1">
            <p className="text-sm text-white">Auto-hide content at report threshold</p>
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
              Threshold
              <input
                type="number"
                min={1}
                max={100}
                value={autoHideReportsThreshold}
                onChange={(e) => setAutoHideReportsThreshold(Number(e.target.value))}
                className="w-16 rounded border border-gray-700 bg-[#111111] px-2 py-1 text-white"
              />
              open reports
            </div>
          </div>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-800 bg-[#1a1a1a] p-3">
          <input
            type="checkbox"
            checked={autoBanOnViolations}
            onChange={(e) => setAutoBanOnViolations(e.target.checked)}
            className="mt-0.5"
          />
          <div className="flex-1">
            <p className="text-sm text-white">Auto-ban users at violation threshold</p>
            <p className="mt-1 text-[11px] text-gray-500">
              Setting is stored; enforcement can be wired to the sanction path when you enable it in production.
            </p>
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
              Threshold
              <input
                type="number"
                min={1}
                max={50}
                value={autoBanViolationsThreshold}
                onChange={(e) => setAutoBanViolationsThreshold(Number(e.target.value))}
                className="w-16 rounded border border-gray-700 bg-[#111111] px-2 py-1 text-white"
              />
              violations
            </div>
          </div>
        </label>
      </div>
    </div>
  );
}
