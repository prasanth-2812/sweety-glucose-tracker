import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/reminderService';
import { formatDisplayDate } from '../utils/dateUtils';

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useRef(null);

  const fetchNotifications = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await listNotifications(signal);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError('Unable to load notifications.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchNotifications(controller.signal);
    return () => controller.abort();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  async function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      await fetchNotifications();
    }
  }

  async function handleMarkRead(id) {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setError('Unable to update notification.');
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      setError('Unable to mark notifications as read.');
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-ink/15 bg-white text-ink/75 transition-colors hover:bg-background hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="In-app notifications"
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-ink/15 bg-white shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Notifications</h2>
              <p className="text-[11px] text-ink/60">
                {unreadCount} unread reminder{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading && notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-xs text-ink/60">
                Loading notifications…
              </p>
            )}

            {error && (
              <p role="alert" className="px-4 py-4 text-center text-xs text-accent">
                {error}
              </p>
            )}

            {!loading && !error && notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-xs text-ink/60">
                No reminders yet. Enable reminders to receive in-app notifications.
              </p>
            )}

            {notifications.length > 0 && (
              <ul className="divide-y divide-ink/10">
                {notifications.map((note) => (
                  <li
                    key={note.id}
                    className={`px-4 py-3 ${note.isRead ? 'bg-white' : 'bg-secondary/45'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">{note.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-ink/75">
                          {note.message}
                        </p>
                        <p className="mt-1 text-[11px] text-ink/50">
                          {formatDisplayDate(note.date)}
                        </p>
                      </div>
                      {!note.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(note.id)}
                          aria-label={`Mark "${note.title}" as read`}
                          className="shrink-0 rounded-md border border-ink/15 bg-white p-1 text-primary hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-ink/10 bg-background px-4 py-2.5 text-right">
            <Link
              to="/reminders"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Manage reminder settings
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

export default NotificationBell;
