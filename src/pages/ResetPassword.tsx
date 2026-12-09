import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { apiService } from '../services/apiService';
import { validatePasswordResetInput } from '../utils/safezoneLogic';

export function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const { changePassword, user, actionLoading } = useSafeZone();

  const [checkingToken, setCheckingToken] = useState(Boolean(token));
  const [tokenValid, setTokenValid] = useState<boolean>(!token);

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    currentPassword?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) return;
    let mounted = true;
    setCheckingToken(true);
    apiService
      .validateResetToken(token)
      .then((valid) => {
        if (!mounted) return;
        setTokenValid(valid);
        setCheckingToken(false);
      })
      .catch(() => {
        if (!mounted) return;
        setTokenValid(false);
        setCheckingToken(false);
      });
    return () => {
      mounted = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!token && !currentPassword) {
      setErrors({ currentPassword: 'Current password is required.' });
      return;
    }

    const validation = validatePasswordResetInput({ password, confirmPassword });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      if (token) {
        await apiService.resetPasswordWithToken({ token, newPassword: password });
        setSuccess(true);
      } else {
        await changePassword(currentPassword, password);
        setSuccess(true);
        window.setTimeout(() => {
          navigate('/profile', { replace: true });
        }, 1200);
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-display font-bold text-navy-900">
            {token ? 'Complete Password Reset' : 'Update Your Password'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {token
              ? 'Choose a strong new password. All your saved contacts and drafts stay intact.'
              : 'Verify your current password and choose a new password'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          {checkingToken ? (
            <div className="py-6 flex flex-col items-center gap-2 text-sm text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-navy-800" />
              <span>Verifying recovery link...</span>
            </div>
          ) : token && !tokenValid ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>
                  This password reset link is invalid, already used, or has expired. Request a fresh link or use your Personal Recovery Key.
                </span>
              </div>
              <Link
                to="/forgot-password"
                className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
              >
                Go to Account Recovery
              </Link>
            </div>
          ) : !token && !user ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed"
              >
                Open the single-use recovery link sent to you, or use Account Recovery to reset your password while signed out.
              </div>
              <Link
                to="/forgot-password"
                className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
              >
                Open Account Recovery
              </Link>
            </div>
          ) : success ? (
            <div className="space-y-4">
              <div
                role="status"
                className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Password updated successfully and prior sessions revoked. Your contacts, drafts, and safety settings are preserved.
                </span>
              </div>
              {token && (
                <Link
                  to="/login"
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
                >
                  Sign In with New Password
                </Link>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {serverError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{serverError}</span>
                </div>
              )}

              {!token && (
                <div>
                  <label
                    htmlFor="reset-current-password"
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
                      id="reset-current-password"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value);
                        if (errors.currentPassword) {
                          setErrors((p) => ({ ...p, currentPassword: undefined }));
                        }
                      }}
                      placeholder="Enter current password"
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                        errors.currentPassword
                          ? 'border-red-500'
                          : 'border-slate-300 focus:border-navy-700'
                      }`}
                    />
                  </div>
                  {errors.currentPassword && (
                    <p role="alert" className="mt-1 text-xs text-red-600">
                      {errors.currentPassword}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    placeholder="8+ characters with letters & numbers"
                    className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                      errors.password
                        ? 'border-red-500'
                        : 'border-slate-300 focus:border-navy-700'
                    }`}
                  />
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {errors.password}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errors.confirmPassword) {
                        setErrors((p) => ({ ...p, confirmPassword: undefined }));
                      }
                    }}
                    placeholder="Re-enter new password"
                    className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                      errors.confirmPassword
                        ? 'border-red-500'
                        : 'border-slate-300 focus:border-navy-700'
                    }`}
                  />
                </div>
                {errors.confirmPassword && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || actionLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {(submitting || actionLoading) && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                <span>{submitting || actionLoading ? 'Updating...' : 'Update Password'}</span>
              </button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 text-center">
            <Link
              to={user && !token ? '/profile' : '/login'}
              className="text-xs font-semibold text-navy-800 hover:underline"
            >
              {user && !token ? 'Back to Profile' : 'Return to Sign In'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
