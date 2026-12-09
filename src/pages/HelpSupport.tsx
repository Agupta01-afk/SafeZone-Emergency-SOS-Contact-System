import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, MessageSquare, PhoneCall, Users } from 'lucide-react';

export function HelpSupport() {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
          Help & Support
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Learn how SafeZone helps college students organize emergency contacts and prepare SOS message drafts.
        </p>
      </div>

      {/* Important Scope Notice */}
      <section className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-start gap-4">
        <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-base font-display font-bold text-red-900">
            Important Safety Notice
          </h3>
          <p className="mt-1.5 text-sm text-red-800 leading-relaxed">
            SafeZone is an emergency contact and SOS message preparation system. It does not automatically dispatch police, campus security, or medical responders, and it does not send SMS or WhatsApp messages in the background. In an immediate physical emergency, always dial your local emergency helpline directly.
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
            Save parents, siblings, roommates, or campus guardians with High, Medium, or Low priority levels.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center mb-3">
            <MessageSquare className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-display font-bold text-navy-900">
            2. Prepare SOS Drafts
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Use the SOS button or Message Preview to enter your location, customize your alert message, and save it to your account.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center mb-3">
            <PhoneCall className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-display font-bold text-navy-900">
            3. Copy & Call Directly
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            Copy your saved message to any messaging app or tap Call / Open SMS App on your selected contacts.
          </p>
        </div>
      </section>

      {/* Account & Data Isolation Note */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-navy-700" aria-hidden="true" />
          <h3 className="text-base font-display font-bold text-navy-900">
            Account Privacy & Data Isolation
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your student account uses SafeZone&apos;s built-in authentication and database—no external project setup is required. All profile details, emergency contacts, SOS drafts, and safety preferences are scoped strictly to your signed-in account.
        </p>

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            to="/contacts"
            className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 transition-colors"
          >
            Go to Emergency Contacts
          </Link>
          <Link
            to="/profile"
            className="px-4 py-2 rounded-lg border border-slate-300 text-navy-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
          >
            Open Student Profile
          </Link>
        </div>
      </section>
    </div>
  );
}
