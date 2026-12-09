import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Calendar, CheckCheck, Menu } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { UserAvatar } from './UserAvatar';

interface NavbarProps {
  pageTitle: string;
  onOpenMobileMenu: () => void;
}

export function Navbar({ pageTitle, onOpenMobileMenu }: NavbarProps) {
  const { profile, notifications, markAllNotificationsRead } = useSafeZone();
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const firstName = profile.display_name.trim().split(/\s+/)[0] || 'Student';

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Hamburger + Page Title & Welcome */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 min-w-[44px] min-h-[44px] flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-display font-bold text-navy-900 truncate">
            {pageTitle}
          </h1>
          <p className="text-xs text-slate-500 truncate hidden sm:block">
            Welcome back, {firstName}
          </p>
        </div>
      </div>

      {/* Right: Date, Notification Popover, Avatar */}
      <div className="flex items-center gap-3 sm:gap-5 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 tabular-nums whitespace-nowrap">
          <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>{formattedDate}</span>
        </div>

        {/* Notifications */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-expanded={notifOpen}
            className="relative p-2 rounded-lg text-slate-600 hover:text-navy-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="region"
              aria-label="Recent notifications"
              className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-sm font-display font-semibold text-navy-900">
                  Activity Log
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-navy-700 hover:text-navy-900 whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-slate-500 text-center">
                    No recent activity yet.
                  </p>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`px-4 py-3 text-left ${
                        item.read ? 'bg-white' : 'bg-navy-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-navy-900">
                          {item.title}
                        </p>
                        {!item.read && (
                          <span className="text-[11px] font-medium text-red-600 shrink-0">
                            New
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {new Date(item.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar */}
        <Link
          to="/profile"
          aria-label={`Profile for ${profile.display_name || profile.email}`}
          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
        >
          <UserAvatar
            name={profile.display_name || profile.email || 'Student'}
            useInitials
            size="sm"
          />
        </Link>
      </div>
    </header>
  );
}
