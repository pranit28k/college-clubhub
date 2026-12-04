import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Building2, GraduationCap, Loader2, Search, Users } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { ClubLogo } from '../../components/ClubLogo';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club } from '../../types/auth';

const CATEGORIES = ['ALL', 'Technical', 'Cultural', 'Sports', 'Literary', 'Social Impact', 'Entrepreneurship', 'Other'];

export function ClubDirectoryPage() {
  const { showToast } = useToast();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');

  const fetchClubs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.clubs.list({
        search: search.trim() || undefined,
        category,
      });
      setClubs(res.clubs);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load clubs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, category, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchClubs();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchClubs]);

  return (
    <AppShell
      title="Explore College Clubs"
      subtitle="Discover recognized student organizations, faculty mentors, and campus communities"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clubs by name, department, topic..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  category === cat
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          </div>
        ) : clubs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8">
            <EmptyState
              icon={Building2}
              title="No active clubs match your search"
              description="Try clearing filters or check back once administration registers new clubs."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {clubs.map((club) => (
              <div
                key={club.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ClubLogo name={club.name} logoUrl={club.logo_url} size="md" />
                      <div>
                        <span className="inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {club.category}
                        </span>
                        <h2 className="mt-1 text-base font-semibold text-slate-900">{club.name}</h2>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                    {club.description}
                  </p>

                  <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        Mentor:{' '}
                        <strong className="font-medium text-slate-800">
                          {club.mentor_name || 'Pending Assignment'}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Award className="h-3.5 w-3.5 text-amber-600" />
                      <span>
                        President:{' '}
                        <strong className="font-medium text-slate-800">
                          {club.president_name || 'Vacant'}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-sky-600" />
                      <span>
                        <strong className="font-medium text-slate-800">
                          {club.member_count ?? 0}
                        </strong>{' '}
                        approved members
                      </span>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  {club.myMembership ? (
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        club.myMembership.membership_status === 'APPROVED'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : club.myMembership.membership_status === 'PENDING'
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {club.myMembership.membership_status === 'APPROVED'
                        ? `Member · ${club.myMembership.position_name}`
                        : club.myMembership.membership_status}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      {club.department || 'Open to all depts'}
                    </span>
                  )}

                  <Link
                    to={`/clubs/${club.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <span>View Details</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
