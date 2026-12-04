import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { NotificationItem } from '../types/auth';
import { EmptyState } from './EmptyState';

export function NotificationsPanel({
  title = 'Notifications',
  compact = false,
}: {
  title?: string;
  compact?: boolean;
}) {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.notifications.list();
      setItems(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore transient error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {
      showToast('Failed to mark notifications as read.', 'error');
    }
  };

  const visibleItems = compact ? items.slice(0, 6) : items;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          {unreadCount > 0 && (
            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              {unreadCount} new
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        </div>
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Club updates, membership decisions, and leadership changes will appear here."
        />
      ) : (
        <ul className="space-y-2.5">
          {visibleItems.map((n) => (
            <li
              key={n.id}
              className={`rounded-lg border p-3 transition ${
                n.is_read
                  ? 'border-slate-100 bg-slate-50/60'
                  : 'border-indigo-200 bg-indigo-50/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!n.is_read && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                    )}
                    <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
