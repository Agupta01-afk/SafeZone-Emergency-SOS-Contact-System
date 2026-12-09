import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Info,
  MapPin,
  Moon,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import { SAFETY_TIPS } from '../data/safetyTips';
import {
  calculateProfileCompletion,
  filterAndSortContacts,
} from '../utils/safezoneLogic';
import { SOSButton } from '../components/SOSButton';
import { ContactCard } from '../components/ContactCard';
import { StatCard } from '../components/StatCard';
import { SafetyTipCard } from '../components/SafetyTipCard';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { RecoveryKeyBanner } from '../components/RecoveryKeyBanner';

const TIP_ICONS = [Moon, MapPin, ShieldCheck];

export function Dashboard() {
  const navigate = useNavigate();
  const {
    contacts,
    drafts,
    alerts,
    capabilities,
    profile,
    preferences,
    dataLoading,
    dataError,
    refreshData,
  } = useSafeZone();
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);

  const sortedContacts = filterAndSortContacts(contacts, '', 'All', 'custom');
  const quickContacts = sortedContacts.slice(0, 3);
  const completion = calculateProfileCompletion(profile, contacts);

  const highCount = contacts.filter((c) => c.priority === 'High').length;
  const mediumCount = contacts.filter((c) => c.priority === 'Medium').length;
  const lowCount = contacts.filter((c) => c.priority === 'Low').length;
  const isSetupReady =
    contacts.length > 0 &&
    (preferences.default_contact_ids.length > 0 || preferences.auto_select_high_priority);

  const firstName = profile.display_name.trim().split(/\s+/)[0] || 'Student';

  const providerSummary = [
    capabilities.smsConfigured ? `SMS (${capabilities.smsProvider})` : 'SMS unavailable',
    capabilities.emailConfigured ? `Email (${capabilities.emailProvider})` : 'Email unavailable',
  ].join(' · ');

  return (
    <div className="space-y-8">
      <RecoveryKeyBanner />

      {dataError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Sync</span>
          </button>
        </div>
      )}

      {/* A. Welcome Section */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <span className="text-xs font-semibold tracking-wider uppercase text-navy-700">
            SafeZone Student Safety Workspace
          </span>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-navy-900 tracking-tight mt-1">
            Your Safety, Our Priority
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Stay connected with the people who matter most,{' '}
            <span className="font-semibold text-navy-900">{firstName}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 px-3.5 py-2 rounded-lg shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          <span className="tabular-nums">
            {contacts.length} contact{contacts.length === 1 ? '' : 's'} ·{' '}
            {drafts.length} draft{drafts.length === 1 ? '' : 's'} ·{' '}
            {alerts.length} alert{alerts.length === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      {/* B + C Primary Workspace Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* B. Emergency SOS Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center shadow-xs">
          <div className="mb-6">
            <h3 className="text-lg font-display font-bold text-navy-900">
              Emergency SOS
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xs mx-auto">
              Prepare an SOS alert, review recipients and optional location, or run an isolated test simulation.
            </p>
          </div>

          <SOSButton onTrigger={() => setSosConfirmOpen(true)} />

          <div className="mt-6 w-full space-y-2 text-left">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed flex items-start gap-2">
              <Info className="w-4 h-4 text-navy-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>What happens next:</strong> Review your message, recipients, and location disclosure before confirming. SafeZone does not contact police or emergency responders ({providerSummary}).
              </span>
            </div>
          </div>
        </div>

        {/* C. Trusted Contacts Quick Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-800 border border-navy-100 flex items-center justify-center">
                  <Users className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-display font-bold text-navy-900">
                    Emergency Contacts
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ordered SOS recipients & quick call shortcuts
                  </p>
                </div>
              </div>

              <Link
                to="/contacts"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <span>Manage Contacts</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {dataLoading && contacts.length === 0 ? (
              <div className="py-8 space-y-3">
                <div className="h-12 bg-slate-100 rounded-xl animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-xl animate-pulse" />
              </div>
            ) : quickContacts.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-navy-900">
                  No emergency contacts configured yet
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Add parents, guardians, or a campus roommate so you can reach them or send SOS alerts immediately.
                </p>
                <Link
                  to="/contacts"
                  className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
                >
                  <span>Add Your First Contact</span>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {quickContacts.map((contact) => (
                  <ContactCard key={contact.id} contact={contact} compact />
                ))}
              </div>
            )}
          </div>

          {sortedContacts.length > 3 && (
            <div className="pt-3 mt-2 border-t border-slate-100 text-right">
              <Link
                to="/contacts"
                className="text-xs font-semibold text-navy-700 hover:text-navy-900"
              >
                View all {sortedContacts.length} emergency contacts →
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* D. Safety Overview */}
      <section aria-labelledby="safety-overview-heading">
        <h3
          id="safety-overview-heading"
          className="text-base sm:text-lg font-display font-bold text-navy-900 mb-4"
        >
          Safety Overview
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            label="Emergency Contacts"
            value={contacts.length}
            status={contacts.length > 0 ? 'success' : 'warning'}
            statusText={contacts.length > 0 ? 'Active' : 'Needs Contact'}
            helperText={
              contacts.length > 0
                ? `${highCount} High, ${mediumCount} Medium, ${lowCount} Low priority`
                : 'Add at least one close family or guardian contact.'
            }
          />
          <StatCard
            label="Profile Completion"
            value={`${completion.percentage}%`}
            status={completion.percentage === 100 ? 'success' : 'warning'}
            statusText={completion.label}
            helperText={`${completion.completedFields} of ${completion.totalFields} student profile & contact checks completed.`}
          />
          <StatCard
            label="Safety Setup Status"
            value={isSetupReady ? 'Ready' : 'Setup Needed'}
            status={isSetupReady ? 'success' : 'warning'}
            statusText={isSetupReady ? 'Configured' : 'Action Needed'}
            helperText={
              preferences.default_contact_ids.length > 0
                ? `${preferences.default_contact_ids.length} default contact(s) pre-selected.`
                : 'Select default recipients & preferences in Safety Setup.'
            }
          />
        </div>
      </section>

      {/* E. Safety Tips */}
      <section aria-labelledby="safety-tips-heading">
        <h3
          id="safety-tips-heading"
          className="text-base sm:text-lg font-display font-bold text-navy-900 mb-4"
        >
          Personal Safety Recommendations
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SAFETY_TIPS.map((tip, index) => (
            <SafetyTipCard
              key={tip.id}
              title={tip.title}
              description={tip.description}
              category={tip.category}
              icon={TIP_ICONS[index % TIP_ICONS.length]}
            />
          ))}
        </div>
      </section>

      {/* SOS Confirmation Dialog */}
      <ConfirmationModal
        isOpen={sosConfirmOpen}
        variant="emergency"
        title="Open SOS Setup & Message Review?"
        description="You will review your SOS message, select or confirm recipients, and choose whether to include your location before any alert is sent or simulated."
        notice="Important: SafeZone never contacts police, ambulance, or emergency services automatically. Pressing Continue opens the SOS setup screen without sending any alert yet."
        confirmLabel="Continue to SOS Setup"
        cancelLabel="Cancel"
        onCancel={() => setSosConfirmOpen(false)}
        onConfirm={() => {
          setSosConfirmOpen(false);
          navigate('/sos-preview');
        }}
      />
    </div>
  );
}
