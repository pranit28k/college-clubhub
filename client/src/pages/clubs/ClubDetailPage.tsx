import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Award, GraduationCap, Loader2, Mail, ShieldAlert, Users } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { StatusBadge } from '../../components/StatusBadge';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubMembership } from '../../types/auth';

export function ClubDetailPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const [club, setClub] = useState<Club | null>(null);
  const [leadership, setLeadership] = useState<
    Array<{
      id: string;
      position: string;
      assigned_at: string;
      student_name: string;
      student_department: string;
    }>
  >([]);
  const [myMembership, setMyMembership] = useState<ClubMembership | null>(null);
  const [canViewFullRoster, setCanViewFullRoster] = useState(false);
  const [members, setMembers] = useState<ClubMembership[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!clubId) return;
    let active = true;
    setLoading(true);
    setError(null);

    api.clubs
      .getDetail(clubId)
      .then((res) => {
        if (!active) return;
        setClub(res.club);
        setLeadership(res.leadership);
        setMyMembership(res.myMembership);
        setCanViewFullRoster(res.canViewFullRoster);
        setMembers(res.members);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load club details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clubId]);

  return (
    <AppShell
      title={club ? club.name : 'Club Details'}
      subtitle={club ? `${club.category} · ${club.department || 'All Departments'}` : undefined}
    >
      <div className="mb-4">
        <Link
          to="/clubs"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore Clubs</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : error || !club ? (
        <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <p className="mt-3 text-sm font-medium text-slate-700">{error || 'Club not found.'}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="flex items-start gap-4">
                <ClubLogo name={club.name} logoUrl={club.logo_url} size="lg" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold text-slate-900">{club.name}</h2>
                    <StatusBadge status={club.status} />
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {club.category}
                    </span>
                  </div>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                    {club.description}
                  </p>
                </div>
              </div>

              <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
                <p className="text-xs text-slate-500">Approved Members</p>
                <p className="text-xl font-semibold tabular-nums text-slate-900">
                  {club.member_count ?? 0}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <GraduationCap className="mt-0.5 h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Assigned Teacher Mentor</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {club.mentor_name || 'Not assigned yet'}
                  </p>
                  {club.mentor_department && (
                    <p className="text-xs text-slate-500">{club.mentor_department}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Award className="mt-0.5 h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Club President</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {club.president_name || 'Vacant'}
                  </p>
                  {club.president_department && (
                    <p className="text-xs text-slate-500">{club.president_department}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Contact Details</p>
                  <p className="text-sm font-medium text-slate-800">
                    {club.contact_details || 'Contact Student Affairs'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Student's own membership status */}
          {myMembership && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
                Your Membership Status
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-slate-900">
                  Status: {myMembership.membership_status}
                </span>
                {myMembership.membership_status === 'APPROVED' && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    Position: {myMembership.position_name}
                  </span>
                )}
                {myMembership.rejection_reason && (
                  <p className="text-xs text-rose-700">
                    Remark: {myMembership.rejection_reason}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Club Leadership Team */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Club Leadership & Officers</h3>
            {leadership.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={Award}
                  title="No officers assigned yet"
                  description="Club leadership roles will appear once assigned."
                />
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {leadership.map((leader) => (
                  <div
                    key={leader.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      {leader.position}
                    </span>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {leader.student_name}
                    </p>
                    <p className="text-xs text-slate-500">{leader.student_department}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Authorized Full Member Roster (Admin / Assigned Mentor / Club President only) */}
          {canViewFullRoster && members && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="text-base font-semibold text-slate-900">Official Club Roster</h3>
                <p className="text-xs text-slate-500">
                  Visible only to administration, assigned teacher mentor, and club president
                </p>
              </div>
              {members.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title="No approved members yet"
                    description="Approved members will appear here."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-4 py-3">Student ID</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-5 py-3">Position</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.map((m) => (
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
          )}
        </div>
      )}
    </AppShell>
  );
}
