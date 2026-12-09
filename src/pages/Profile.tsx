import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { UserAvatar } from '../components/UserAvatar';
import { apiService } from '../services/apiService';
import {
  isValidEmail,
  validatePasswordResetInput,
} from '../utils/safezoneLogic';

export function Profile() {
  const navigate = useNavigate();
  const {
    profile,
    user,
    contacts,
    drafts,
    alerts,
    capabilities,
    dataLoading,
    actionLoading,
    updateDisplayName,
    changePassword,
    regenerateRecoveryKey,
    requestEmailChange,
    verifyEmailChange,
    cancelEmailChange,
    clearStoredLocations,
    deleteAccount,
    refreshSession,
    signOut,
  } = useSafeZone();

  // Display name state
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Email change state
  const [newEmail, setNewEmail] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Password change state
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

  // Recovery key state
  const [recoveryKeyPassword, setRecoveryKeyPassword] = useState('');
  const [recoveryKeyError, setRecoveryKeyError] = useState<string | null>(null);

  // Export & deletion state
  const [exporting, setExporting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    if (trimmed.length < 2 || trimmed.length > 100) {
      setNameError('Display name must be between 2 and 100 characters.');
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

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailChangeError(null);

    if (!isValidEmail(newEmail)) {
      setEmailChangeError('Enter a valid new email address.');
      return;
    }
    if (!emailChangePassword) {
      setEmailChangeError('Enter your current password to verify this email change.');
      return;
    }

    try {
      await requestEmailChange(newEmail.trim(), emailChangePassword);
      setNewEmail('');
      setEmailChangePassword('');
    } catch (err) {
      setEmailChangeError(
        err instanceof Error ? err.message : 'Unable to start email verification.'
      );
    }
  };

  const handleVerifyEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    if (!/^\d{6}$/.test(verifyCode.trim())) {
      setVerifyError('Enter the 6-digit verification code sent to your new email.');
      return;
    }
    try {
      await verifyEmailChange(verifyCode.trim());
      setVerifyCode('');
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to verify code.'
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

  const handleRotateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryKeyError(null);
    if (!recoveryKeyPassword) {
      setRecoveryKeyError('Enter your current password to generate a new recovery key.');
      return;
    }
    try {
      await regenerateRecoveryKey(recoveryKeyPassword);
      setRecoveryKeyPassword('');
    } catch (err) {
      setRecoveryKeyError(
        err instanceof Error ? err.message : 'Unable to generate recovery key.'
      );
    }
  };

  const handleExportAccount = async () => {
    setExporting(true);
    try {
      const jsonText = await apiService.exportAccountJson();
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'safezone-account-export.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in capital letters to confirm permanent deletion.');
      return;
    }
    if (!deletePassword) {
      setDeleteError('Enter your current password to delete your account.');
      return;
    }
    try {
      await deleteAccount(deletePassword, deleteConfirmText.trim());
      navigate('/login', { replace: true });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete account.'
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
            Student Profile & Security
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Manage your account details, verified email address, password, recovery key, and stored data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshSession()}
            disabled={actionLoading}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Renew Session</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            disabled={actionLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Account Overview & Display Name Card */}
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
              {drafts.length} saved draft{drafts.length === 1 ? '' : 's'} ·{' '}
              {alerts.length} SOS alert record{alerts.length === 1 ? '' : 's'}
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
                  aria-invalid={Boolean(nameError)}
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
                Active Sign-In Email
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                value={profile.email}
                readOnly
                disabled
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600 cursor-not-allowed"
              />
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

      {/* Update & Verify Email Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Update Sign-In Email (Verification Required)
            </h3>
          </div>
        </div>

        {!capabilities.emailConfigured && !profile.pending_email && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            Changing your sign-in email requires a verification code sent to the new address. Because an email delivery provider (<span className="font-mono">RESEND_API_KEY</span> or <span className="font-mono">SMTP_HOST</span>) is not configured on this server, email changes are currently disabled and your existing email remains protected.
          </div>
        )}

        {profile.pending_email ? (
          <form onSubmit={handleVerifyEmailChange} noValidate className="space-y-4">
            <div className="p-3.5 rounded-xl bg-navy-50 border border-navy-100 text-xs text-navy-900 leading-relaxed">
              Pending email change to <strong>{profile.pending_email}</strong>. Your current email (<strong>{profile.email}</strong>) remains active until you enter the 6-digit verification code sent to the new address.
            </div>

            {verifyError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                {verifyError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label htmlFor="verify-email-code" className="sr-only">
                  6-digit verification code
                </label>
                <input
                  id="verify-email-code"
                  type="text"
                  inputMode="numeric"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm text-navy-900 focus:outline-none focus:border-navy-700"
                />
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                Verify & Switch Email
              </button>
              <button
                type="button"
                onClick={() => void cancelEmailChange()}
                disabled={actionLoading}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRequestEmailChange} noValidate className="space-y-4">
            {emailChangeError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                {emailChangeError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-new-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  New Email Address
                </label>
                <input
                  id="profile-new-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new.email@university.edu"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email-current-pw"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Current Password
                </label>
                <input
                  id="profile-email-current-pw"
                  type="password"
                  autoComplete="current-password"
                  value={emailChangePassword}
                  onChange={(e) => setEmailChangePassword(e.target.value)}
                  placeholder="Verify current password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
              >
                Send Email Verification Code
              </button>
            </div>
          </form>
        )}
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
              <span>Your password has been updated and other sessions signed out.</span>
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
                placeholder="8+ chars, letter & number"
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

      {/* Personal Recovery Key Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Personal Recovery Key
            </h3>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
              profile.has_recovery_key
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {profile.has_recovery_key ? 'Active Key Stored (Hashed)' : 'Not Generated'}
          </span>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Your recovery key allows password recovery without losing your contacts or SOS history—even when email reset is unavailable. Generating a new key retires the previous one immediately.
        </p>

        <form onSubmit={handleRotateRecoveryKey} noValidate className="space-y-3">
          {recoveryKeyError && (
            <p role="alert" className="text-xs text-red-600">
              {recoveryKeyError}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="recovery-key-pw" className="sr-only">
                Current password to generate recovery key
              </label>
              <input
                id="recovery-key-pw"
                type="password"
                autoComplete="current-password"
                value={recoveryKeyPassword}
                onChange={(e) => setRecoveryKeyPassword(e.target.value)}
                placeholder="Enter current password to rotate key"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700"
              />
            </div>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              {profile.has_recovery_key ? 'Generate Replacement Key' : 'Generate Recovery Key'}
            </button>
          </div>
        </form>
      </section>

      {/* Account Data, Privacy Controls & Export */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h3 className="text-base font-display font-bold text-navy-900">
            Stored Data, Export & Location Privacy
          </h3>
          <Link to="/privacy" className="text-xs font-semibold text-navy-700 hover:underline">
            Read Privacy Notice
          </Link>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          SafeZone stores your profile, emergency contacts, saved SOS drafts, and alert delivery logs on the server strictly scoped to your account. Precise location coordinates are only stored if you explicitly include them in a draft or alert.
        </p>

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

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleExportAccount()}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{exporting ? 'Preparing Export...' : 'Export Account Data (JSON)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void clearStoredLocations()}
            disabled={actionLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Clear Stored Location Snapshots</span>
          </button>
        </div>
      </section>

      {/* Permanent Account Deletion */}
      <section className="bg-white border border-red-200 rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-display font-bold text-red-900">
          Delete SafeZone Account Permanently
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Deleting your account permanently removes your profile, all emergency contacts, SOS drafts, alert history, and safety settings. This action cannot be undone, and your data cannot be recovered afterward.
        </p>

        <form onSubmit={handleDeleteAccount} noValidate className="space-y-3">
          {deleteError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              {deleteError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="delete-account-pw"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Current Password
              </label>
              <input
                id="delete-account-pw"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label
                htmlFor="delete-account-confirm"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Type <span className="font-mono font-bold">DELETE</span> to confirm
              </label>
              <input
                id="delete-account-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm text-navy-900 focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={actionLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Delete Account Permanently</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
