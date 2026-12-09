import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { UserAvatar } from '../components/UserAvatar';
import { validatePasswordResetInput } from '../utils/safezoneLogic';

export function Profile() {
  const navigate = useNavigate();
  const {
    profile,
    user,
    contacts,
    drafts,
    dataLoading,
    actionLoading,
    updateDisplayName,
    changePassword,
    signOut,
  } = useSafeZone();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{
    currentPassword?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [passwordServerError, setPasswordServerError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  useEffect(() => {
    setDisplayName(profile.display_name);
  }, [profile.display_name]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSavedSuccess(false);

    const trimmed = displayName.trim();
    if (!trimmed) {
      setNameError('Display name cannot be empty.');
      return;
    }
    if (trimmed.length < 2) {
      setNameError('Display name must be at least 2 characters.');
      return;
    }

    setNameError(null);
    try {
      await updateDisplayName(trimmed);
      setSavedSuccess(true);
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to save display name.'
      );
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordServerError(null);
    setPasswordSuccess(false);

    if (!currentPassword) {
      setPasswordErrors({ currentPassword: 'Current password is required.' });
      return;
    }

    const validation = validatePasswordResetInput({
      password: newPassword,
      confirmPassword,
    });
    if (!validation.valid) {
      setPasswordErrors(validation.errors);
      return;
    }

    setPasswordErrors({});
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
    } catch (err) {
      setPasswordServerError(
        err instanceof Error ? err.message : 'Unable to change password.'
      );
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  if (dataLoading && !profile.user_id) {
    return (
      <div className="max-w-3xl space-y-6">
        <div className="h-8 w-48 bg-slate-200 rounded-lg animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
            Student Profile & Account
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            View your account details, update your SafeZone display name, or change your password.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={actionLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Account Overview Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100">
          <UserAvatar
            name={profile.display_name || profile.email || 'Student'}
            useInitials
            size="lg"
          />
          <div className="min-w-0">
            <h3 className="text-lg font-display font-bold text-navy-900 truncate">
              {profile.display_name || 'Student'}
            </h3>
            <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-0.5 truncate">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>{profile.email}</span>
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {contacts.length} emergency contact{contacts.length === 1 ? '' : 's'} ·{' '}
              {drafts.length} saved SOS draft{drafts.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveName} noValidate className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {savedSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Your display name has been saved to your SafeZone account.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Display Name <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="profile-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (nameError) setNameError(null);
                    if (savedSuccess) setSavedSuccess(false);
                  }}
                  placeholder="Your full name"
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                    nameError
                      ? 'border-red-500'
                      : 'border-slate-300 focus:border-navy-700'
                  }`}
                />
              </div>
              {nameError && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {nameError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-email-readonly"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Account Email
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                value={profile.email}
                readOnly
                disabled
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500 cursor-not-allowed"
              />
              <p className="mt-1 text-xs text-slate-500">
                Registered student sign-in email.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/setup"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Configure Safety Preferences & Campus Info</span>
            </Link>

            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {actionLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{actionLoading ? 'Saving...' : 'Save Display Name'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Change Password Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <KeyRound className="w-4 h-4 text-navy-700" aria-hidden="true" />
          <h3 className="text-base font-display font-bold text-navy-900">
            Change Password
          </h3>
        </div>

        <form onSubmit={handleChangePassword} noValidate className="space-y-4">
          {passwordServerError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{passwordServerError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Your password has been updated.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="profile-current-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Current Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="profile-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (passwordErrors.currentPassword) {
                      setPasswordErrors((p) => ({ ...p, currentPassword: undefined }));
                    }
                  }}
                  placeholder="Current password"
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                    passwordErrors.currentPassword
                      ? 'border-red-500'
                      : 'border-slate-300 focus:border-navy-700'
                  }`}
                />
              </div>
              {passwordErrors.currentPassword && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {passwordErrors.currentPassword}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-new-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                New Password
              </label>
              <input
                id="profile-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (passwordErrors.password) {
                    setPasswordErrors((p) => ({ ...p, password: undefined }));
                  }
                }}
                placeholder="Min 6 characters"
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                  passwordErrors.password
                    ? 'border-red-500'
                    : 'border-slate-300 focus:border-navy-700'
                }`}
              />
              {passwordErrors.password && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {passwordErrors.password}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-confirm-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (passwordErrors.confirmPassword) {
                    setPasswordErrors((p) => ({ ...p, confirmPassword: undefined }));
                  }
                }}
                placeholder="Re-enter password"
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                  passwordErrors.confirmPassword
                    ? 'border-red-500'
                    : 'border-slate-300 focus:border-navy-700'
                }`}
              />
              {passwordErrors.confirmPassword && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {passwordErrors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <span>Update Password</span>
            </button>
          </div>
        </form>
      </section>

      {/* Account Metadata */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-display font-bold text-navy-900">
          Account Information
        </h3>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <dt className="text-xs text-slate-500">Authenticated User ID</dt>
            <dd className="mt-1 font-mono text-xs text-navy-900 break-all">
              {user?.id || profile.user_id}
            </dd>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <dt className="text-xs text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>Account Created</span>
            </dt>
            <dd className="mt-1 text-xs font-medium text-navy-900 tabular-nums">
              {user?.created_at
                ? new Date(user.created_at).toLocaleString()
                : 'Unavailable'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
