import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { apiService, type RecoveryStatusPayload } from '../services/apiService';
import {
  isValidEmail,
  validatePasswordResetInput,
} from '../utils/safezoneLogic';

type RecoveryTab = 'email' | 'key' | 'admin';

export function ForgotPassword() {
  const [status, setStatus] = useState<RecoveryStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [activeTab, setActiveTab] = useState<RecoveryTab>('email');

  // Email tab state
  const [emailInput, setEmailInput] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Recovery key tab state
  const [keyEmail, setKeyEmail] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [keyErrors, setKeyErrors] = useState<{
    email?: string;
    recoveryKey?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [keyServerError, setKeyServerError] = useState<string | null>(null);
  const [keySubmitting, setKeySubmitting] = useState(false);
  const [nextRecoveryKey, setNextRecoveryKey] = useState<string | null>(null);
  const [copiedNextKey, setCopiedNextKey] = useState(false);

  useEffect(() => {
    let mounted = true;
    apiService
      .getRecoveryStatus()
      .then((res) => {
        if (!mounted) return;
        setStatus(res);
        setLoadingStatus(false);
        if (!res.emailConfigured) {
          setActiveTab('key');
        }
      })
      .catch(() => {
        if (!mounted) return;
        setStatus({
          emailConfigured: false,
          emailProvider: null,
          recoveryKeySupported: true,
          adminRecoveryAvailable: true,
        });
        setLoadingStatus(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleEmailResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);

    if (!isValidEmail(emailInput)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError(null);
    setEmailSending(true);
    try {
      const res = await apiService.requestPasswordReset(emailInput.trim());
      if (res.sent) {
        setEmailFeedback({
          type: 'success',
          message:
            res.message ||
            'If an account matches that email address, a single-use password reset link has been sent.',
        });
      } else {
        setEmailFeedback({
          type: 'error',
          message:
            'Email delivery is not configured on this server. No reset email was sent.',
        });
      }
    } catch (err) {
      setEmailFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to process password reset request.',
      });
    } finally {
      setEmailSending(false);
    }
  };

  const handleKeyRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyServerError(null);

    const nextErrors: typeof keyErrors = {};
    if (!isValidEmail(keyEmail)) {
      nextErrors.email = 'Enter the email address for your SafeZone account.';
    }
    if (recoveryKey.replace(/[^a-zA-Z0-9]/g, '').length < 16) {
      nextErrors.recoveryKey = 'Enter your 24-character Personal Recovery Key.';
    }
    const pwValidation = validatePasswordResetInput({
      password: newPassword,
      confirmPassword,
    });
    if (!pwValidation.valid) {
      nextErrors.password = pwValidation.errors.password;
      nextErrors.confirmPassword = pwValidation.errors.confirmPassword;
    }

    if (Object.keys(nextErrors).length > 0) {
      setKeyErrors(nextErrors);
      return;
    }

    setKeyErrors({});
    setKeySubmitting(true);
    try {
      const res = await apiService.recoverWithKey({
        email: keyEmail.trim(),
        recoveryKey,
        newPassword,
      });
      setNextRecoveryKey(res.nextRecoveryKey);
    } catch (err) {
      setKeyServerError(
        err instanceof Error ? err.message : 'Unable to recover account.'
      );
    } finally {
      setKeySubmitting(false);
    }
  };

  const handleCopyNextKey = async () => {
    if (!nextRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(nextRecoveryKey);
      setCopiedNextKey(true);
      window.setTimeout(() => setCopiedNextKey(false), 2500);
    } catch {
      // Clipboard blocked; key stays visible on screen to copy manually
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-display font-bold text-navy-900">
            Account & Password Recovery
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Recover access to your existing SafeZone account without losing your contacts or drafts
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          {/* Method Tabs */}
          <div
            role="tablist"
            aria-label="Password recovery methods"
            className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'email'}
              onClick={() => setActiveTab('email')}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'email'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Reset Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'key'}
              onClick={() => setActiveTab('key')}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'key'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Recovery Key
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'admin'}
              onClick={() => setActiveTab('admin')}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'admin'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Admin Help
            </button>
          </div>

          {loadingStatus ? (
            <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          ) : activeTab === 'email' ? (
            <div className="space-y-4">
              {!status?.emailConfigured ? (
                <div
                  role="status"
                  className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-2 leading-relaxed"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Transactional email delivery is not configured
                      </p>
                      <p className="mt-1 text-xs text-amber-900">
                        This server does not have <span className="font-mono">RESEND_API_KEY</span> or <span className="font-mono">SMTP_HOST</span> configured, so reset emails cannot be sent right now. Choose <strong>Recovery Key</strong> or <strong>Admin Help</strong> above to recover your existing account with all data preserved.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEmailResetRequest} noValidate className="space-y-4">
                  {emailFeedback && (
                    <div
                      role={emailFeedback.type === 'error' ? 'alert' : 'status'}
                      className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 leading-relaxed ${
                        emailFeedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {emailFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <span>{emailFeedback.message}</span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="forgot-email"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Account Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        value={emailInput}
                        aria-invalid={Boolean(emailError)}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          if (emailError) setEmailError(null);
                        }}
                        placeholder="student@university.edu"
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                          emailError
                            ? 'border-red-500'
                            : 'border-slate-300 focus:border-navy-700'
                        }`}
                      />
                    </div>
                    {emailError && (
                      <p role="alert" className="mt-1 text-xs text-red-600">
                        {emailError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={emailSending}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {emailSending && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {emailSending ? 'Sending Reset Link...' : 'Send Password Reset Link'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          ) : activeTab === 'key' ? (
            nextRecoveryKey ? (
              <div role="status" className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Password reset complete — all contacts and drafts preserved
                    </p>
                    <p className="mt-1 text-xs text-emerald-900">
                      Your previous recovery key has been retired. Save this new single-use replacement recovery key in a safe place before signing in:
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <code className="font-mono text-xs sm:text-sm font-semibold text-navy-900 break-all">
                    {nextRecoveryKey}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyNextKey}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shrink-0"
                  >
                    {copiedNextKey ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedNextKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleKeyRecoverySubmit} noValidate className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Enter the Personal Recovery Key you saved when creating your account (or generated in Profile) to set a new password while keeping all your saved data.
                </p>

                {keyServerError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{keyServerError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="recover-key-email"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Account Email Address
                  </label>
                  <input
                    id="recover-key-email"
                    type="email"
                    autoComplete="email"
                    value={keyEmail}
                    onChange={(e) => {
                      setKeyEmail(e.target.value);
                      if (keyErrors.email) setKeyErrors((p) => ({ ...p, email: undefined }));
                    }}
                    placeholder="student@university.edu"
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                      keyErrors.email
                        ? 'border-red-500'
                        : 'border-slate-300 focus:border-navy-700'
                    }`}
                  />
                  {keyErrors.email && (
                    <p role="alert" className="mt-1 text-xs text-red-600">
                      {keyErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="recover-key-input"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Personal Recovery Key
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="recover-key-input"
                      type="text"
                      value={recoveryKey}
                      onChange={(e) => {
                        setRecoveryKey(e.target.value);
                        if (keyErrors.recoveryKey) {
                          setKeyErrors((p) => ({ ...p, recoveryKey: undefined }));
                        }
                      }}
                      placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border font-mono text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                        keyErrors.recoveryKey
                          ? 'border-red-500'
                          : 'border-slate-300 focus:border-navy-700'
                      }`}
                    />
                  </div>
                  {keyErrors.recoveryKey && (
                    <p role="alert" className="mt-1 text-xs text-red-600">
                      {keyErrors.recoveryKey}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="recover-new-password"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      New Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="recover-new-password"
                        type="password"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (keyErrors.password) {
                            setKeyErrors((p) => ({ ...p, password: undefined }));
                          }
                        }}
                        placeholder="8+ chars, letter & number"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                          keyErrors.password
                            ? 'border-red-500'
                            : 'border-slate-300 focus:border-navy-700'
                        }`}
                      />
                    </div>
                    {keyErrors.password && (
                      <p role="alert" className="mt-1 text-xs text-red-600">
                        {keyErrors.password}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="recover-confirm-password"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="recover-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (keyErrors.confirmPassword) {
                          setKeyErrors((p) => ({ ...p, confirmPassword: undefined }));
                        }
                      }}
                      placeholder="Re-enter password"
                      className={`w-full px-3 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                        keyErrors.confirmPassword
                          ? 'border-red-500'
                          : 'border-slate-300 focus:border-navy-700'
                      }`}
                    />
                    {keyErrors.confirmPassword && (
                      <p role="alert" className="mt-1 text-xs text-red-600">
                        {keyErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={keySubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {keySubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {keySubmitting ? 'Resetting Password...' : 'Reset Password with Recovery Key'}
                  </span>
                </button>
              </form>
            )
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 flex items-start gap-3 leading-relaxed">
                <UserCog className="w-5 h-5 text-navy-700 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-semibold text-navy-900">
                    Administrator Account Recovery
                  </p>
                  <p className="text-xs text-slate-600">
                    If you lost both your password and your Personal Recovery Key and email delivery is unavailable, an authorized administrator can verify your identity out-of-band and generate a single-use, 30-minute password reset link without viewing your contacts or SOS history.
                  </p>
                </div>
              </div>

              <Link
                to="/admin-recovery"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
              >
                <UserCog className="w-4 h-4" />
                <span>Open Administrator Recovery Console</span>
              </Link>
            </div>
          )}

          {/* Single Sign-In Return Link (no duplicate links) */}
          <div className="pt-4 border-t border-slate-100 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Return to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
