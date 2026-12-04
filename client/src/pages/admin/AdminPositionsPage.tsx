import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Loader2, Lock, Plus, Power } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { api, ApiError } from '../../lib/api';
import type { Club, ClubPosition, ClubStatus } from '../../types/auth';

export function AdminPositionsPage() {
  const { showToast } = useToast();
  const [positions, setPositions] = useState<ClubPosition[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);

  const [positionName, setPositionName] = useState('');
  const [description, setDescription] = useState('');
  const [clubId, setClubId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [posRes, clubsRes] = await Promise.all([
        api.admin.listPositions(),
        api.admin.listClubs(),
      ]);
      setPositions(posRes.positions);
      setClubs(clubsRes.clubs);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load positions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.admin.createPosition({
        position_name: positionName.trim(),
        description: description.trim() || null,
        club_id: clubId || null,
      });
      showToast('Club position created.', 'success');
      setPositionName('');
      setDescription('');
      setClubId('');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to create position.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (pos: ClubPosition) => {
    const nextStatus: ClubStatus = pos.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.admin.updatePosition(pos.id, { status: nextStatus });
      showToast(`Position "${pos.position_name}" marked ${nextStatus.toLowerCase()}.`, 'info');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update position.', 'error');
    }
  };

  return (
    <AppShell
      title="Club Positions Management"
      subtitle="Customize available club officer and member roles assignable by club presidents"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreate}
          className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Add Custom Position</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Create global positions for all clubs or restrict a position to a specific club.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Position Name *
              </label>
              <input
                type="text"
                required
                value={positionName}
                onChange={(e) => setPositionName(e.target.value)}
                placeholder="e.g., Sponsorship Lead"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Scope (Optional Club)
              </label>
              <select
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Global (All Clubs)</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} only
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Responsibilities for this role..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Add Position</span>
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">Available Club Positions</h2>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Position</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {positions.map((pos) => (
                    <tr key={pos.id}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{pos.position_name}</span>
                          {pos.is_system_reserved === 1 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              <Lock className="h-3 w-3" />
                              Admin Reserved
                            </span>
                          )}
                        </div>
                        {pos.description && (
                          <p className="mt-0.5 text-xs text-slate-500">{pos.description}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {pos.club_name || 'Global'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={pos.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {pos.is_system_reserved === 1 ? (
                          <span className="text-xs text-slate-400">Protected</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(pos)}
                            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                              pos.status === 'ACTIVE'
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{pos.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
