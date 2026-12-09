import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, Lock, Mail, Shield } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { validateLoginInput } from '../utils/safezoneLogic';

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, actionLoading } = useSafeZone();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const validation = validateLoginInput({ email, password });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    try {
      await signIn(email, password);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="w-11 h-11 rounded-xl bg-red-600 flex items-center justify-center shadow-sm mb-3">
            <svg
              viewBox="0 0 24 24"
              className="w-6 h-6 text-white"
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
          <h1 className="text-2xl font-display font-bold text-navy-900 tracking-tight">
            Sign in to SAFEZONE
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your emergency contacts, preferences, and SOS alerts
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          {serverError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  aria-invalid={Boolean(errors.email)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  }}
                  placeholder="student@university.edu"
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                    errors.email
                      ? 'border-red-500'
                      : 'border-slate-300 focus:border-navy-700'
                  }`}
                />
              </div>
              {errors.email && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={Boolean(errors.password)}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="Enter your password"
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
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

            <button
              type="submit"
              disabled={actionLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{actionLoading ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>

          <p className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
            New to SafeZone?{' '}
            <Link
              to="/register"
              className="font-semibold text-navy-900 hover:underline"
            >
              Create a student account
            </Link>
          </p>
        </div>

        <div className="text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>
            Sessions use HttpOnly cookies.{' '}
            <Link to="/privacy" className="text-navy-800 font-medium hover:underline">
              Privacy & Data Practices
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}
