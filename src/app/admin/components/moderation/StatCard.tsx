interface StatCardProps {
  label: string;
  value?: number;
  icon: React.ReactNode;
}

export function StatCard({ label, value, icon }: StatCardProps) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 shadow-lg">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-1 text-2xl text-white">{value ?? '—'}</p>
        </div>
        {icon}
      </div>
    </div>
  );
}
