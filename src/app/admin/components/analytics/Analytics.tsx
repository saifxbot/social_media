import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, TrendingDown, AlertCircle, Users, Flag } from 'lucide-react';

const reportsOverTime = [
  { date: 'Mon', reports: 45, resolved: 38 },
  { date: 'Tue', reports: 52, resolved: 45 },
  { date: 'Wed', reports: 38, resolved: 40 },
  { date: 'Thu', reports: 65, resolved: 58 },
  { date: 'Fri', reports: 78, resolved: 70 },
  { date: 'Sat', reports: 92, resolved: 85 },
  { date: 'Sun', reports: 68, resolved: 62 },
];

const violationCategories = [
  { name: 'Hate Speech', value: 156, color: '#ef4444' },
  { name: 'Spam', value: 234, color: '#f59e0b' },
  { name: 'Harassment', value: 178, color: '#f97316' },
  { name: 'Copyright', value: 89, color: '#8b5cf6' },
  { name: 'Misinformation', value: 134, color: '#06b6d4' },
  { name: 'Other', value: 67, color: '#6b7280' },
];

const topReportedUsers = [
  { username: '@spam_account_1', reports: 45, violations: 12 },
  { username: '@toxic_user_99', reports: 38, violations: 8 },
  { username: '@copyright_violator', reports: 32, violations: 15 },
  { username: '@harassment_user', reports: 28, violations: 6 },
  { username: '@misinformation_spreader', reports: 24, violations: 9 },
];

const moderatorPerformance = [
  { name: 'Alice', reviewed: 234, approved: 156, removed: 78 },
  { name: 'Bob', reviewed: 198, approved: 142, removed: 56 },
  { name: 'Carol', reviewed: 267, approved: 189, removed: 78 },
  { name: 'Dave', reviewed: 145, approved: 98, removed: 47 },
  { name: 'Eve', reviewed: 189, approved: 134, removed: 55 },
];

export function Analytics() {
  return (
    <div className="space-y-6 p-6">
      {/* Header Stats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Reports This Week</p>
              <p className="mt-1 text-2xl text-white">438</p>
              <div className="mt-2 flex items-center gap-1">
                <TrendingUp className="h-4 w-4 text-green-500" />
                <span className="text-sm text-green-500">+12%</span>
              </div>
            </div>
            <Flag className="h-8 w-8 text-blue-500" />
          </div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Resolution Rate</p>
              <p className="mt-1 text-2xl text-white">89%</p>
              <div className="mt-2 flex items-center gap-1">
                <TrendingDown className="h-4 w-4 text-red-500" />
                <span className="text-sm text-red-500">-3%</span>
              </div>
            </div>
            <AlertCircle className="h-8 w-8 text-green-500" />
          </div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Avg Response Time</p>
              <p className="mt-1 text-2xl text-white">2.4h</p>
              <div className="mt-2 flex items-center gap-1">
                <TrendingDown className="h-4 w-4 text-green-500" />
                <span className="text-sm text-green-500">-15%</span>
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Active Moderators</p>
              <p className="mt-1 text-2xl text-white">12</p>
            </div>
            <Users className="h-8 w-8 text-purple-500" />
          </div>
        </div>
      </div>

      {/* Reports Over Time */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="border-b border-gray-800 p-6">
          <h3 className="text-white">Reports Over Time</h3>
          <p className="mt-1 text-sm text-gray-500">Weekly report and resolution trends</p>
        </div>
        <div className="p-6">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={reportsOverTime}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="date" stroke="#6b7280" />
              <YAxis stroke="#6b7280" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1a1a1a',
                  border: '1px solid #374151',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              />
              <Legend />
              <Line type="monotone" dataKey="reports" stroke="#3b82f6" strokeWidth={2} name="Total Reports" />
              <Line type="monotone" dataKey="resolved" stroke="#10b981" strokeWidth={2} name="Resolved" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Violation Categories */}
        <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
          <div className="border-b border-gray-800 p-6">
            <h3 className="text-white">Top Violation Categories</h3>
            <p className="mt-1 text-sm text-gray-500">Distribution of report types</p>
          </div>
          <div className="p-6">
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={violationCategories}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value">
                  {violationCategories.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                    color: '#fff',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {violationCategories.map((category, index) => (
                <div key={index} className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full" style={{ backgroundColor: category.color }} />
                  <span className="text-sm text-gray-400">{category.name}</span>
                  <span className="ml-auto text-sm text-white">{category.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Reported Users */}
        <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
          <div className="border-b border-gray-800 p-6">
            <h3 className="text-white">Most Reported Users</h3>
            <p className="mt-1 text-sm text-gray-500">Users with highest report counts</p>
          </div>
          <div className="p-6">
            <div className="space-y-4">
              {topReportedUsers.map((user, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between rounded-lg border border-gray-800 bg-[#1a1a1a] p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-orange-600">
                      <span className="text-white">#{index + 1}</span>
                    </div>
                    <div>
                      <p className="text-white">{user.username}</p>
                      <p className="text-sm text-gray-500">{user.violations} violations</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-red-400">{user.reports}</p>
                    <p className="text-xs text-gray-500">reports</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Moderator Performance */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="border-b border-gray-800 p-6">
          <h3 className="text-white">Moderator Performance</h3>
          <p className="mt-1 text-sm text-gray-500">Review activity by moderator this week</p>
        </div>
        <div className="p-6">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={moderatorPerformance}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="name" stroke="#6b7280" />
              <YAxis stroke="#6b7280" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1a1a1a',
                  border: '1px solid #374151',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              />
              <Legend />
              <Bar dataKey="reviewed" fill="#3b82f6" name="Reviewed" />
              <Bar dataKey="approved" fill="#10b981" name="Approved" />
              <Bar dataKey="removed" fill="#ef4444" name="Removed" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
