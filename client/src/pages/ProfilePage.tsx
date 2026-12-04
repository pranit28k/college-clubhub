import React, { useState } from 'react';
import { Award, KeyRound, Loader2, Save, UserCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { RoleBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';

export function ProfilePage() {
  const { user, setUser, presidentAssignments } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const [profileImage, setProfileImage] = useState(user?.profile_image ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { user: updated } = await api.auth.updateProfile({
        full_name: fullName.trim(),
        department: department.trim(),
        profile_image: profileImage.trim() || null,
      });
      setUser(updated);
      showToast('Profile details updated.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'error');
      return;
    }

    setSavingPassword(true);
    try {
      const { user: updated } = await api.auth.updateProfile({
        currentPassword,
        newPassword,
      });
      setUser(updated);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <AppShell title="My Profile" subtitle="Manage your personal information and security settings">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Account summary card */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <UserCheck className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900">{user.full_name}</h2>
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">ID Number</dt>
                <dd className="font-mono text-xs font-semibold text-slate-800">
                  {user.student_or_employee_id}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Primary Role</dt>
                <dd>
                  <RoleBadge role={user.primary_role} />
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Account Status</dt>
                <dd>
                  <StatusBadge status={user.account_status} />
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Department</dt>
                <dd className="font-medium text-slate-800">{user.department}</dd>
              </div>
            </dl>
          </div>

          {user.primary_role === 'STUDENT' && presidentAssignments.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5">
              <div className="flex items-center gap-2 text-amber-900">
                <Award className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-semibold">Active Club Leadership</h3>
              </div>
              <ul className="mt-3 space-y-2">
                {presidentAssignments.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-xs"
                  >
                    <p className="font-semibold text-slate-900">{item.club_name}</p>
                    <p className="text-slate-500">
                      {item.position} · ID: <span className="font-mono">{item.club_id}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Editable profile & password */}
        <div className="space-y-6 lg:col-span-2">
          <form
            onSubmit={handleProfileSave}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <h2 className="text-base font-semibold text-slate-900">Profile Details</h2>
            <p className="mt-1 text-xs text-slate-500">
              Primary role and institutional ID can only be modified by an administrator.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Profile Image URL (Optional)
                </label>
                <input
                  type="url"
                  value={profileImage}
                  onChange={(e) => setProfileImage(e.target.value)}
                  placeholder="https://example.edu/avatars/user.jpg"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{savingProfile ? 'Saving...' : 'Save changes'}</span>
              </button>
            </div>
          </form>

          <form
            onSubmit={handlePasswordChange}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  New Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update password</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
