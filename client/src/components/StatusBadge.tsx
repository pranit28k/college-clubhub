import type { AccountStatus, LeadershipStatus, PrimaryRole } from '../types/auth';

export function RoleBadge({ role }: { role: PrimaryRole }) {
  const styles =
    role === 'ADMIN'
      ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
      : role === 'TEACHER'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-sky-200 bg-sky-50 text-sky-700';

  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles}`}>
      {role}
    </span>
  );
}

export function StatusBadge({ status }: { status: AccountStatus | LeadershipStatus }) {
  const isActive = status === 'ACTIVE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isActive
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-slate-200 bg-slate-100 text-slate-600'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
      />
      {status}
    </span>
  );
}
