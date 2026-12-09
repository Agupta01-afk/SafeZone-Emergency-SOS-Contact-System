import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, KeyRound } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';

export function ForgotPassword() {
  const { user } = useSafeZone();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-display font-bold text-navy-900">
            Password Recovery
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage or update your SafeZone account password
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 flex items-start gap-3 leading-relaxed">
            <Info className="w-5 h-5 text-navy-700 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="font-semibold text-navy-900">
                Built-in local accounts (no external email service)
              </p>
              <p>
                SafeZone runs with its own self-contained database so no external email provider or third-party account is required. Because email delivery is not configured, automated password reset emails cannot be sent while signed out.
              </p>
            </div>
          </div>

          {user ? (
            <Link
              to="/profile"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change Password in Profile</span>
            </Link>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                If you are signed in, you can change your password anytime from your{' '}
                <strong className="text-navy-900">Profile</strong> page. If you cannot remember your password, you can register a new student account.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link
                  to="/login"
                  className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
                >
                  Back to Sign In
                </Link>
                <Link
                  to="/register"
                  className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-sm font-semibold transition-colors"
                >
                  Create New Account
                </Link>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
