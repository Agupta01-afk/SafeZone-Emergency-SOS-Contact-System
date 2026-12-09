import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { apiService, type AdminUserSummary } from '../services/apiService';

export function AdminRecovery() {
  const [status, setStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    authenticated: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [query, setQuery] = useState('');
  const [issuedLink, setIssuedLink] = useState<{
    email: string;
    resetUrl: string;
    resetPath: string;
    expiresAt: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    const list = await apiService.listAdminUsers();
    setUsers(list);
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const s = await apiService.getAdminStatus();
      setStatus(s);
      if (s.authenticated) {
        await loadUsers();
      }
    } catch {
      setError('Unable to check administrator status.');
    } finally {
      setLoading(false);
    }
  }, [loadUsers]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passcode.length < 10 || !/[A-Za-z]/.test(passcode) || !/\d/.test(passcode)) {
      setError(
        'Administrator passcode must be at least 10 characters and include letters and numbers.'
      );
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }

    setBusy(true);
    try {
      await apiService.setupAdmin(passcode);
      setPasscode('');
      setConfirmPasscode('');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete setup.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passcode) {
      setError('Administrator passcode is required.');
      return;
    }

    setBusy(true);
    try {
      await apiService.loginAdmin(passcode);
      setPasscode('');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueLink = async (user: AdminUserSummary) => {
    setError(null);
    setBusy(true);
    try {
      const link = await apiService.createAdminRecoveryLink({ userId: user.id });
      setIssuedLink(link);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate reset link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!issuedLink) return;
    try {
      await navigator.clipboard.writeText(issuedLink.resetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback: full link remains selectable
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center">
          <div className="w-11 h-11 rounded-xl bg-navy-900 text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
            <UserCog className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-display font-bold text-navy-900">
            Administrator Account Recovery
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Issue single-use password reset links while keeping student contacts and SOS data private
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          {loading ? (
            <div className="h-36 bg-slate-100 rounded-xl animate-pulse" />
          ) : !status?.authenticated ? (
            !status?.envConfigured && !status?.claimed ? (
              <form onSubmit={handleFirstRunSetup} noValidate className="space-y-4">
                <div className="p-4 rounded-xl bg-navy-50 border border-navy-100 text-xs text-navy-900 leading-relaxed">
                  <strong>First-Run Administrator Setup:</strong> Set an administrator passcode to claim recovery access (or set <span className="font-mono">ADMIN_RECOVERY_SECRET</span> in server environment variables).
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-setup-passcode"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Set Administrator Passcode
                  </label>
                  <input
                    id="admin-setup-passcode"
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="10+ characters with letters and numbers"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-setup-confirm"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Confirm Administrator Passcode
                  </label>
                  <input
                    id="admin-setup-confirm"
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Claim Administrator Access</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} noValidate className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-login-passcode"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Administrator Passcode
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-login-passcode"
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Enter administrator passcode"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Sign In as Administrator</span>
                </button>
              </form>
            )
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Administrator Session Active</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiService.logoutAdmin();
                    setIssuedLink(null);
                    await refreshStatus();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Lock Console</span>
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {issuedLink && (
                <div
                  role="status"
                  className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-emerald-900">
                    Single-use recovery link generated for {issuedLink.email} (expires{' '}
                    {new Date(issuedLink.expiresAt).toLocaleTimeString()})
                  </p>
                  <div className="p-2.5 rounded-lg bg-white border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <code className="text-xs font-mono text-navy-900 break-all">
                      {issuedLink.resetUrl}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 text-white text-xs font-semibold shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy Link'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="admin-user-search" className="sr-only">
                  Search student accounts by email or name
                </label>
                <input
                  id="admin-user-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search student accounts by email or name..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700"
                />
              </div>

              {filteredUsers.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No matching student accounts found.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-navy-900 truncate">
                          {u.display_name || 'Student'}
                        </p>
                        <p className="text-xs text-slate-600 truncate">{u.email}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleIssueLink(u)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Generate Reset Link</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <Link
              to="/forgot-password"
              className="inline-flex items-center gap-1.5 font-semibold text-navy-800 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Account Recovery</span>
            </Link>
            <Link to="/login" className="font-semibold text-slate-600 hover:text-navy-900 hover:underline">
              Sign In Page
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
