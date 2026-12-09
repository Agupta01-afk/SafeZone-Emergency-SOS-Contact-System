import React, { useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  MessageSquareWarning,
  ShieldCheck,
  HelpCircle,
  UserCircle,
  LogOut,
  X,
  ChevronRight,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { UserAvatar } from './UserAvatar';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/contacts', label: 'Emergency Contacts', icon: Users },
  { to: '/sos-preview', label: 'SOS Message Preview', icon: MessageSquareWarning },
  { to: '/setup', label: 'Safety Setup', icon: ShieldCheck },
  { to: '/profile', label: 'Profile', icon: UserCircle },
  { to: '/help', label: 'Help & Support', icon: HelpCircle },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate();
  const { profile, contacts, signOut, actionLoading } = useSafeZone();

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const handleLogout = async () => {
    await signOut();
    onCloseMobile();
    navigate('/login', { replace: true });
  };

  const navContent = (
    <div className="flex flex-col h-full bg-navy-900 text-slate-100 select-none">
      {/* Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg py-1"
        >
          <div className="w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center shadow-sm shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </div>
          <span className="font-display font-bold tracking-tight text-lg text-white whitespace-nowrap">
            SAFEZONE
          </span>
        </NavLink>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `group flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white/12 text-white border border-white/15 shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-white/8 border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.to === '/sos-preview'
                          ? isActive
                            ? 'text-red-400'
                            : 'text-red-400/80 group-hover:text-red-400'
                          : isActive
                          ? 'text-white'
                          : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.to === '/contacts' && (
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {contacts.length}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Student Profile + Logout */}
      <div className="p-3 border-t border-white/10 shrink-0 space-y-1.5">
        <NavLink
          to="/profile"
          onClick={onCloseMobile}
          className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-white/8 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          aria-label={`Student profile: ${profile.display_name || 'Student'}. Open Profile`}
        >
          <UserAvatar
            name={profile.display_name || profile.email || 'Student'}
            useInitials
            size="md"
            className="border-white/20"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {profile.display_name || 'Student'}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {profile.campus_info || profile.email}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </NavLink>

        <button
          type="button"
          onClick={handleLogout}
          disabled={actionLoading}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/8 transition-colors disabled:opacity-60"
        >
          <LogOut className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-navy-800 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] h-full z-10 shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
