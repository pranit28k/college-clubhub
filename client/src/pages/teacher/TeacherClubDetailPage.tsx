import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, ShieldAlert, Users, X } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubMembership } from '../../types/auth';

export function TeacherClubDetailPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const { showToast } = useToast();

  const [club, setClub] = useState<Club | null>(null);
  const [memberships, setMemberships] = useState<ClubMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClub = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.teacher.getClubDetail(clubId);
      setClub(res.club);
      setMemberships(res.memberships);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load mentored club.');
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void loadClub();
  }, [loadClub]);

  const handleReview = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    let reason: string | undefined;
    if (decision === 'REJECTED') {
      reason = window.prompt('Optional rejection remark:') ?? undefined;
    }
    try {
      await api.teacher.reviewMembership(id, decision, reason);
      showToast(`Membership request ${decision.toLowerCase()}.`, 'success');
      await loadClub();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to review request.', 'error');
    }
  };

  const pending = memberships.filter((m) => m.membership_status === 'PENDING');
  const approved = memberships.filter((m) => m.membership_status === 'APPROVED');

  return (
    <AppShell
      title={club ? `${club.name} — Mentor View` : 'Mentored Club'}
      subtitle="Faculty mentor oversight and membership approval queue"
    >
      <div className="mb-4">
        <Link
          to="/teacher"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Faculty Dashboard</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : error || !club ? (
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">Access Restricted</h2>
          <p className="mt-1 text-sm text-slate-600">{error || 'Club not found.'}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <ClubLogo name={club.name} logoUrl={club.logo_url} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-semibold text-slate-900">{club.name}</h2>
                  <StatusBadge status={club.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {club.category} · President: {club.president_name || 'Vacant'}
                </p>
              </div>
            </div>
            <div className="flex gap-3 text-center">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2">
                <p className="text-xs text-slate-500">Members</p>
                <p className="text-lg font-semibold text-slate-900">{approved.length}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2">
                <p className="text-xs text-amber-700">Pending</p>
                <p className="text-lg font-semibold text-amber-800">{pending.length}</p>
              </div>
            </div>
          </div>

          {/* Pending queue */}
          {pending.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-xs">
              <div className="border-b border-amber-100 bg-amber-50/50 px-6 py-4">
                <h3 className="text-base font-semibold text-slate-900">Pending Approvals</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {pending.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {item.student_name}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          ({item.student_code})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.student_department} · Requested by {item.requested_by_name}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReview(item.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReview(item.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Official member list */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Official Club Members</h3>
            </div>
            {approved.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No approved members yet"
                  description="Approved members will appear in this roster."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-5 py-3">Position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {approved.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{m.student_name}</p>
                          <p className="text-xs text-slate-500">{m.student_email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {m.student_code}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{m.student_department}</td>
                        <td className="px-5 py-3 font-medium text-slate-800">{m.position_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
