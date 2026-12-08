'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import UserMetricSparkline, { type SparkPoint } from '@/app/admin/components/analytics/users/UserMetricSparkline';
import { getCountryName } from '@/lib/location/countries';

type UserDetail = {
  generatedAt: string;
  sessions28d: number;
  averageSessionDurationMinutes: number | null;
  dailySessions: Array<{ date: string; count: number }>;
  cardTrends: {
    sessions: SparkPoint[];
    averageDuration: SparkPoint[];
    watchCompletion: SparkPoint[] | null;
    contentDiversity: SparkPoint[] | null;
  };
  user: {
    publicId: string;
    gender: string | null;
    country: string | null;
    createdAt: string;
    moderationStatus: string;
    interests: Array<{ interestKey: string }>;
    UserSegment: { segmentType: string } | null;
    engagementMetrics: {
      lastActiveAt: string;
      isAtRisk: boolean;
      riskScore: number;
      sessionFrequency7d: number;
      sessionFrequency30d: number;
    } | null;
    contentMetrics: {
      categoryAffinity30d: Record<string, number> | null;
      watchCompletionRate30d: number;
      contentDiversityScore30d: number;
      discoveryRate30d: number;
      computedAt: string;
    } | null;
    watchHistories: Array<{
      lastWatchedAt: string;
      progress: number;
      completed: boolean;
      video: { id: number; title: string; category: string; duration: number | null };
    }>;
    _count: {
      followers: number;
      following: number;
      channels: number;
      post: number;
      videos: number;
      comments: number;
      watchLaters: number;
      reports: number;
    };
  };
};

function title(value: string | null | undefined): string {
  return value
    ? value
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    : '—';
}

function card(label: string, value: string | number, points: SparkPoint[] | null, trendLabel: string) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
      <p className="text-sm text-gray-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
      <UserMetricSparkline points={points} label={trendLabel} />
      <p className="mt-1 text-xs text-gray-500">{trendLabel}</p>
    </div>
  );
}

export default function UserAnalyticsDetailPage() {
  const id = useParams<{ id: string }>()?.id;
  const [data, setData] = useState<UserDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setError('User ID unavailable');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/analytics/admin/users/${encodeURIComponent(id)}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error(response.status === 404 ? 'User not found' : 'User analytics could not be loaded');
        setData((await response.json()) as UserDetail);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'User analytics could not be loaded');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  if (loading) return <div className="p-6 text-gray-400">Loading user…</div>;
  if (error || !data)
    return (
      <div className="p-6 text-red-400" role="alert">
        {error || 'User analytics unavailable'}
      </div>
    );

  const user = data.user;
  const affinity = user.contentMetrics?.categoryAffinity30d;
  const categories =
    affinity && typeof affinity === 'object' && !Array.isArray(affinity)
      ? Object.entries(affinity)
          .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
      : [];

  return (
    <div className="space-y-6 p-6 text-white">
      <Link href="/admin/analytics/users" className="text-sm text-emerald-400 hover:underline">
        ← Users
      </Link>
      <div className="rounded-xl border border-gray-800 bg-[#111111] p-6">
        <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">User 360</p>
        <h1 className="mt-2 break-all font-mono text-lg font-semibold sm:text-2xl">{user.publicId}</h1>
        <div className="mt-4 grid gap-3 text-sm text-gray-300 sm:grid-cols-2 lg:grid-cols-4">
          <div>Joined: {new Date(user.createdAt).toLocaleDateString()}</div>
          <div>Country: {user.country ? getCountryName(user.country) : '—'}</div>
          <div>Gender: {title(user.gender)}</div>
          <div>Account: {title(user.moderationStatus)}</div>
          <div>Persona: {title(user.UserSegment?.segmentType)}</div>
          <div>At-risk: {user.engagementMetrics ? (user.engagementMetrics.isAtRisk ? 'Yes' : 'No') : '—'}</div>
          <div>Followers: {user._count.followers.toLocaleString()}</div>
          <div>Following: {user._count.following.toLocaleString()}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {card('Sessions (28d)', data.sessions28d.toLocaleString(), data.cardTrends.sessions, 'Daily sessions (UTC)')}
        {card(
          'Average session duration (28d)',
          data.averageSessionDurationMinutes === null ? '—' : `${data.averageSessionDurationMinutes.toFixed(1)} min`,
          data.cardTrends.averageDuration,
          'Daily mean duration (minutes, UTC)',
        )}
        {card(
          'Content diversity (30d)',
          user.contentMetrics ? user.contentMetrics.contentDiversityScore30d.toFixed(2) : '—',
          data.cardTrends.contentDiversity,
          'Daily category diversity (UTC)',
        )}
        {card(
          'Watch completion (30d)',
          user.contentMetrics ? `${(user.contentMetrics.watchCompletionRate30d * 100).toFixed(1)}%` : '—',
          data.cardTrends.watchCompletion,
          'Daily mean playback completion (%, UTC)',
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h2 className="font-medium">Category affinity</h2>
          <p className="mt-1 text-xs text-gray-500">Stored 30-day content profile</p>
          <div className="mt-4 space-y-2 text-sm">
            {categories.length ? (
              categories.map(([category, value]) => (
                <div key={category} className="flex justify-between gap-3">
                  <span>{title(category)}</span>
                  <span className="text-emerald-400">{value.toFixed(2)}</span>
                </div>
              ))
            ) : (
              <p className="text-gray-500">No category profile available.</p>
            )}
          </div>
        </section>
        <section className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h2 className="font-medium">Activity & content</h2>
          <dl className="mt-4 space-y-2 text-sm">
            {[
              ['Sessions per day (7d)', user.engagementMetrics?.sessionFrequency7d.toFixed(2) ?? '—'],
              ['Posts', user._count.post],
              ['Videos', user._count.videos],
              ['Comments', user._count.comments],
              ['Channels', user._count.channels],
              ['Watch Later', user._count.watchLaters],
            ].map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3">
                <dt className="text-gray-400">{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h2 className="font-medium">Selected interests</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {user.interests.length ? (
              user.interests.map((interest) => (
                <span
                  key={interest.interestKey}
                  className="rounded-full border border-emerald-900 bg-emerald-950 px-3 py-1 text-xs text-emerald-300">
                  {title(interest.interestKey)}
                </span>
              ))
            ) : (
              <p className="text-sm text-gray-500">No selected interests.</p>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-gray-800 bg-[#111111] p-5">
        <h2 className="font-medium">Daily sessions</h2>
        <p className="mt-1 text-xs text-gray-500">Last 28 days, UTC</p>
        <div className="mt-4 h-56" role="img" aria-label="Daily sessions chart">
          {data.sessions28d > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.dailySessions}>
                <XAxis dataKey="date" tick={{ fill: '#9ca3af', fontSize: 11 }} minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fill: '#9ca3af', fontSize: 11 }} width={35} />
                <Tooltip contentStyle={{ background: '#171717', border: '1px solid #374151' }} />
                <Line dataKey="count" name="Sessions" stroke="#34d399" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-gray-500">
              No sessions in this period.
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-gray-800 bg-[#111111] p-5">
        <h2 className="font-medium">Recent watch history</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-gray-800 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-3">Video</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Last watched</th>
                <th className="px-3 py-3">Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {user.watchHistories.map((item) => (
                <tr key={item.video.id}>
                  <td className="px-3 py-3">{item.video.title}</td>
                  <td className="px-3 py-3 text-gray-400">{title(item.video.category)}</td>
                  <td className="px-3 py-3 text-gray-400">{new Date(item.lastWatchedAt).toLocaleString()}</td>
                  <td className="px-3 py-3">{item.completed ? 'Yes' : 'No'}</td>
                </tr>
              ))}
              {!user.watchHistories.length && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                    No watch history.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-gray-500">
        Generated {new Date(data.generatedAt).toLocaleString()} · Profile aggregates may refresh on a nightly schedule.
      </p>
    </div>
  );
}
