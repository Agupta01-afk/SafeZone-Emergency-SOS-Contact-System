import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  Lock,
  MapPin,
  MessageSquare,
  PhoneCall,
  Send,
  Shield,
  Users,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';

export function HelpSupport({ standalone = false }: { standalone?: boolean }) {
  const { user, capabilities } = useSafeZone();

  const content = (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
            Help, Privacy & Data Practices
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Understand how SafeZone works, what data is stored, what an SOS sends, and current delivery limitations.
          </p>
        </div>

        {!user && (
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        )}
      </div>

      {/* Important Scope & Emergency Services Disclaimer */}
      <section className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-start gap-4">
        <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-base font-display font-bold text-red-900">
            Important Safety & Emergency Services Disclaimer
          </h3>
          <p className="mt-1.5 text-sm text-red-800 leading-relaxed">
            SafeZone does <strong>not</strong> connect to 911, 112, campus police, or medical responders, and push notifications are not supported in this web application. In an immediate physical emergency, always call your local emergency number directly.
          </p>
          <p className="mt-2 text-xs text-red-900">
            Server status right now: SMS delivery is{' '}
            <strong>{capabilities.smsConfigured ? `enabled (${capabilities.smsProvider})` : 'not configured'}</strong>, and Email delivery is{' '}
            <strong>{capabilities.emailConfigured ? `enabled (${capabilities.emailProvider})` : 'not configured'}</strong>.
            When a server provider is unavailable, alerts honestly show <em>Provider Unavailable</em> and provide manual Call / SMS / WhatsApp shortcuts on your device.
          </p>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center mb-3">
            <Users className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-display font-bold text-navy-900">
            1. Add Emergency Contacts
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Save parents, siblings, roommates, or campus contacts with relationship, country-validated phone numbers, optional email, delivery preferences, and recipient order.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center mb-3">
            <MessageSquare className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-display font-bold text-navy-900">
            2. Review & Cancel Window
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Inspect the exact message, selected recipients, and optional location before confirming. Live sends and Isolated Test Mode both include a 5-second cancel window.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center mb-3">
            <PhoneCall className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-display font-bold text-navy-900">
            3. Delivery Tracking & Fallback
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Track per-recipient status (Delivered, Simulated, Failed, or Provider Unavailable), retry failed live deliveries, or tap direct Call / SMS App / WhatsApp fallbacks.
          </p>
        </div>
      </section>

      {/* What Data Is Stored */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
          <Database className="w-4 h-4 text-navy-700" aria-hidden="true" />
          <h3 className="text-base font-display font-bold text-navy-900">
            What Account Data Is Stored
          </h3>
        </div>
        <ul className="space-y-2 text-sm text-slate-600 leading-relaxed list-disc pl-5">
          <li>
            <strong>Account & Authentication:</strong> Sign-in email, account creation/sign-in timestamps, scrypt-salted password hash (never plaintext), optional hashed Personal Recovery Key, SHA-256 session cookie tokens, rate-limit counters, and account recovery audit timestamps.
          </li>
          <li>
            <strong>Student Profile & Preferences:</strong> Your display name, optional personal phone number, optional dorm/campus note, and safety setup preferences.
          </li>
          <li>
            <strong>Emergency Contacts:</strong> Each contact&apos;s name, relationship, country code, normalized E.164 phone number, optional email, preferred notification channel, priority, and custom display order.
          </li>
          <li>
            <strong>SOS Drafts & Alert Records:</strong> Saved message drafts and SOS alert history (mode: live or test simulation, status, message text, whether location was included, and per-recipient delivery timestamps/statuses/error messages).
          </li>
        </ul>
      </section>

      {/* What an SOS Sends & Location Practices */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              What an SOS Sends & Who Receives It
            </h3>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            When you confirm a <strong>Live SOS</strong> and the 5-second cancel window completes, SafeZone sends only the exact emergency message text shown in your review dialog—and only to the contacts you selected, via SMS (Twilio) and/or Email (Resend or SMTP) if configured on the server.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            In <strong>Isolated Test Mode</strong>, no external provider is contacted and no recipients receive any message.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Location Sharing & Minimization
            </h3>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Location sharing is strictly opt-in per SOS. SafeZone does not track your device in the background. Browser coordinates are requested only when you press <strong>Allow Location Once</strong>, and you can decline or toggle location off before sending.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            If included, the location snapshot is embedded in your SOS text and stored with that alert record until you clear stored locations or delete your account.
          </p>
        </div>
      </section>

      {/* Security Practices & Account Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-navy-700" aria-hidden="true" />
          <h3 className="text-base font-display font-bold text-navy-900">
            Security Practices, Recovery & Your Rights
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Passwords and personal recovery keys are stored using per-record salted scrypt hashes, session/reset tokens are SHA-256 hashed, cookies are HttpOnly, and every query checks ownership against your authenticated user ID. No network system is immune to all risks, and messages sent via external SMS/Email providers are governed by those providers&apos; transmission practices once dispatched.
        </p>
        <p className="text-sm text-slate-600 leading-relaxed">
          You can recover your password without creating a duplicate account using email reset (when configured), your Personal Recovery Key, or Administrator Recovery (`/admin-recovery`). From your Profile, you can export all stored data as JSON, clear stored location snapshots, or permanently delete your account.
        </p>

        <div className="pt-2 flex flex-wrap gap-3">
          {user ? (
            <>
              <Link
                to="/sos-preview"
                className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors"
              >
                Open SOS Alert Center
              </Link>
              <Link
                to="/contacts"
                className="px-4 py-2 rounded-lg border border-slate-300 text-navy-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Manage Contacts
              </Link>
              <Link
                to="/profile"
                className="px-4 py-2 rounded-lg border border-slate-300 text-navy-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Profile, Export & Deletion
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors"
              >
                Sign In to SafeZone
              </Link>
              <Link
                to="/forgot-password"
                className="px-4 py-2 rounded-lg border border-slate-300 text-navy-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Account Recovery Options
              </Link>
            </>
          )}
        </div>
      </section>
    </div>
  );

  if (standalone && !user) {
    return (
      <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto mb-6 flex items-center justify-between">
          <Link to="/login" className="inline-flex items-center gap-2.5 text-navy-900">
            <div className="w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center shadow-xs">
              <Shield className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <span className="font-display font-bold tracking-tight text-lg">SAFEZONE</span>
          </Link>
        </div>
        {content}
      </div>
    );
  }

  return content;
}
