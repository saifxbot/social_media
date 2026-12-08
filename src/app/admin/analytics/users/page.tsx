'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Search, Users, Activity, Tv, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import UserMetricSparkline, { type SparkPoint } from '@/app/admin/components/analytics/users/UserMetricSparkline';
import CountryAutocomplete from '@/app/admin/components/analytics/users/CountryAutocomplete';
import { getCountryName } from '@/lib/location/countries';

type UserRow = {
  id: string;
  publicId: string;
  gender: string | null;
  age: number | null;
  country: string | null;
  createdAt: string;
  interests: string[];
  persona: string | null;
  atRisk: boolean;
  sessions7d: number;
  lastSessionAt: string | null;
};

type UsersResponse = {
  generatedAt: string;
  days: number;
  summary: {
    registeredUsers: number;
    activeUsers: number;
    approvedChannelOwners: number;
    atRiskUsers: number;
  };
  registrationTrend: Array<{ date: string; newUsers: number }>;
  summaryTrends: {
    registrations: SparkPoint[];
    dailyActiveUsers: SparkPoint[];
    approvedOwners: SparkPoint[];
    atRiskUsers: SparkPoint[];
  };
  users: UserRow[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const personaOptions = [
  'PASSIVE_CONSUMER',
  'INTERACTIVE_CONSUMER',
  'COMMUNITY_PARTICIPANT',
  'CONTENT_CREATOR',
  'SUPER_USER',
  'AT_RISK',
  'DORMANT',
];

function label(value: string | null): string {
  return value
    ? value
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    : '—';
}

function metricCard(
  title: string,
  value: number | undefined,
  description: string,
  Icon: typeof Users,
  trend: SparkPoint[] | undefined,
  trendLabel: string,
) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
      <div className="flex items-center justify-between text-sm text-gray-400">
        <span>{title}</span>
        <Icon className="h-4 w-4 text-emerald-400" />
      </div>
      <div className="mt-3 text-3xl font-semibold text-white">{value === undefined ? '—' : value.toLocaleString()}</div>
      <p className="mt-2 text-xs text-gray-500">{description}</p>
      <UserMetricSparkline
        points={trend}
        label={trendLabel}
        color={title === 'At-risk users' ? '#fbbf24' : undefined}
      />
      <p className="mt-1 text-xs text-gray-500">{trendLabel}</p>
    </div>
  );
}

export default function UsersAnalyticsPage() {
  const [search, setSearch] = useState('');
  const [days, setDays] = useState(30);
  const [gender, setGender] = useState('');
  const [country, setCountry] = useState('');
  const [ageRange, setAgeRange] = useState('');
  const [interest, setInterest] = useState('');
  const [persona, setPersona] = useState('');
  const [risk, setRisk] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<UsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const query = useMemo(() => {
    const params = new URLSearchParams({ days: String(days), page: String(page) });
    for (const [key, value] of Object.entries({ search, gender, country, age: ageRange, interest, persona, risk })) {
      if (value.trim()) params.set(key, value.trim());
    }
    return params.toString();
  }, [search, days, gender, country, ageRange, interest, persona, risk, page]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError('');
        try {
          const response = await fetch(`/api/analytics/admin/users?${query}`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          if (!response.ok)
            throw new Error(response.status === 403 ? 'Access denied' : 'Users analytics could not be loaded');
          setData((await response.json()) as UsersResponse);
        } catch (cause) {
          if (!controller.signal.aborted) {
            setData(null);
            setError(cause instanceof Error ? cause.message : 'Users analytics could not be loaded');
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      search || country || interest ? 250 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, search, country, interest]);

  const resetPage = (change: (value: string) => void, value: string) => {
    change(value);
    setPage(1);
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">Analytics Dashboards</p>
        <h1 className="mt-1 text-2xl font-semibold">Users</h1>
        <p className="mt-1 text-sm text-gray-400">Explore real accounts, activity and interests.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metricCard(
          'Registered users',
          data?.summary.registeredUsers,
          'Current non-deleted accounts',
          Users,
          data?.summaryTrends.registrations,
          'Daily registrations (UTC)',
        )}
        {metricCard(
          `Active users (${days}d)`,
          data?.summary.activeUsers,
          'Distinct users with a session',
          Activity,
          data?.summaryTrends.dailyActiveUsers,
          'Daily active users (UTC)',
        )}
        {metricCard(
          'Approved channel owners',
          data?.summary.approvedChannelOwners,
          'Distinct users with an approved request',
          Tv,
          data?.summaryTrends.approvedOwners,
          'Daily newly approved owners (UTC)',
        )}
        {metricCard(
          'At-risk users',
          data?.summary.atRiskUsers,
          'Latest computed risk flag',
          AlertTriangle,
          data?.summaryTrends.atRiskUsers,
          'Nightly at-risk users (UTC)',
        )}
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">New registrations</h2>
            <p className="text-xs text-gray-500">Daily new accounts in UTC; this is a count, not a cumulative total.</p>
          </div>
          <select
            aria-label="Activity window"
            value={days}
            onChange={(event) => {
              setDays(Number(event.target.value));
              setPage(1);
            }}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>
        <div className="h-52" role="img" aria-label="Daily new registrations chart">
          {data?.registrationTrend.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.registrationTrend}>
                <XAxis dataKey="date" tick={{ fill: '#9ca3af', fontSize: 11 }} minTickGap={28} />
                <YAxis allowDecimals={false} tick={{ fill: '#9ca3af', fontSize: 11 }} width={35} />
                <Tooltip contentStyle={{ background: '#171717', border: '1px solid #374151' }} />
                <Line
                  type="monotone"
                  dataKey="newUsers"
                  name="New users"
                  stroke="#34d399"
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-gray-500">
              No registration data for this period.
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-gray-800 bg-[#111111] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">User directory</h2>
          <span className="text-xs text-gray-400">
            {data ? `${data.pagination.total.toLocaleString()} matching users` : '—'}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-500" />
            <input
              aria-label="Search users"
              placeholder="Search by public ID"
              value={search}
              onChange={(event) => resetPage(setSearch, event.target.value)}
              className="w-full rounded-md border border-gray-700 bg-[#171717] py-2 pl-9 pr-3 text-sm"
            />
          </label>
          <select
            aria-label="Gender"
            value={gender}
            onChange={(event) => resetPage(setGender, event.target.value)}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm">
            <option value="">All genders</option>
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
          </select>
          <select
            aria-label="Age"
            value={ageRange}
            onChange={(event) => resetPage(setAgeRange, event.target.value)}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm">
            <option value="">All ages</option>
            {['18-24', '25-34', '35-44', '45-54', '55+'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <CountryAutocomplete value={country} onChange={(code) => resetPage(setCountry, code)} />
          <input
            aria-label="Interest"
            placeholder="Interest key"
            value={interest}
            onChange={(event) => resetPage(setInterest, event.target.value)}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm"
          />
          <select
            aria-label="Persona"
            value={persona}
            onChange={(event) => resetPage(setPersona, event.target.value)}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm">
            <option value="">All personas</option>
            {personaOptions.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
          <select
            aria-label="Risk status"
            value={risk}
            onChange={(event) => resetPage(setRisk, event.target.value)}
            className="rounded-md border border-gray-700 bg-[#171717] px-3 py-2 text-sm">
            <option value="">All risk states</option>
            <option value="at-risk">At-risk</option>
          </select>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-gray-800 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-3">Public ID</th>
                <th className="px-3 py-3">Gender / Age</th>
                <th className="px-3 py-3">Country</th>
                <th className="px-3 py-3">Interests</th>
                <th className="px-3 py-3">Persona</th>
                <th className="px-3 py-3">Risk</th>
                <th className="px-3 py-3">Sessions 7d</th>
                <th className="px-3 py-3">Last session in 7d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {data?.users.map((user) => (
                <tr key={user.id} className="hover:bg-[#181818]">
                  <td className="px-3 py-3">
                    <Link
                      className="font-mono text-xs font-medium text-emerald-400 hover:underline"
                      href={`/admin/analytics/users/${encodeURIComponent(user.id)}`}>
                      {user.publicId}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-gray-300">
                    {label(user.gender)} / {user.age ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-gray-300">{user.country ? getCountryName(user.country) : '—'}</td>
                  <td className="px-3 py-3 text-gray-300">{user.interests.length ? user.interests.join(', ') : '—'}</td>
                  <td className="px-3 py-3 text-gray-300">{label(user.persona)}</td>
                  <td className="px-3 py-3">
                    {user.atRisk ? (
                      <span className="text-amber-400">At-risk</span>
                    ) : (
                      <span className="text-gray-500">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-gray-300">{user.sessions7d}</td>
                  <td className="px-3 py-3 text-gray-300">
                    {user.lastSessionAt ? new Date(user.lastSessionAt).toLocaleString() : '—'}
                  </td>
                </tr>
              ))}
              {!loading && data?.users.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-gray-500">
                    No users match these filters.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-gray-500">
                    Loading users…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between text-sm text-gray-400">
          <span>{data ? `Page ${data.pagination.page} of ${Math.max(data.pagination.totalPages, 1)}` : '—'}</span>
          <div className="flex gap-2">
            <button
              aria-label="Previous page"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => value - 1)}
              className="rounded-md border border-gray-700 p-2 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              aria-label="Next page"
              disabled={!data || page >= data.pagination.totalPages || loading}
              onClick={() => setPage((value) => value + 1)}
              className="rounded-md border border-gray-700 p-2 disabled:opacity-40">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      {data && (
        <p className="text-xs text-gray-500">
          Generated {new Date(data.generatedAt).toLocaleString()} · Session activity is based on the selected window.
        </p>
      )}
    </div>
  );
}
