import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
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

const TIP_ICONS = [Moon, MapPin, ShieldCheck];

export function Dashboard() {
  const navigate = useNavigate();
  const {
    contacts,
    drafts,
    profile,
    preferences,
    dataLoading,
    dataError,
    refreshData,
  } = useSafeZone();
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);

  const sortedContacts = filterAndSortContacts(contacts, '');
  const quickContacts = sortedContacts.slice(0, 3);
  const completion = calculateProfileCompletion(profile, contacts);

  const highCount = contacts.filter((c) => c.priority === 'High').length;
  const mediumCount = contacts.filter((c) => c.priority === 'Medium').length;
  const lowCount = contacts.filter((c) => c.priority === 'Low').length;

  const isSetupReady =
    contacts.length > 0 && Boolean(profile.display_name.trim());

  return (
    <div className="space-y-8">
      {dataError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 font-semibold text-xs hover:bg-red-100 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* A. Welcome Section */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-navy-900 tracking-tight text-balance">
            Your Safety, Our Priority
          </h2>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600">
            Stay connected with the people who matter most.
          </p>
        </div>

        <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-navy-900">
            {profile.display_name || profile.email}
          </span>
          {profile.campus_info && (
            <>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="text-slate-500">{profile.campus_info}</span>
            </>
          )}
        </div>
      </section>

      {/* Main Focal Split: B. Emergency SOS Card + C. Emergency Contacts Quick Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Emergency SOS Card */}
        <section
          aria-labelledby="sos-card-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center"
        >
          <h3 id="sos-card-heading" className="sr-only">
            Emergency SOS Message Preparation
          </h3>
          <SOSButton onTrigger={() => setSosConfirmOpen(true)} />
        </section>

        {/* Emergency Contacts Quick Panel */}
        <section
          aria-labelledby="quick-contacts-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="min-w-0">
                <h3
                  id="quick-contacts-heading"
                  className="text-base sm:text-lg font-display font-bold text-navy-900"
                >
                  Emergency Contacts Quick Panel
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  One-tap call shortcuts to your highest-priority emergency contacts
                </p>
              </div>

              <button
                type="button"
                onClick={() => navigate('/contacts')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-navy-900 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>Manage Contacts</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {dataLoading && contacts.length === 0 ? (
              <div className="mt-4 space-y-3">
                <div className="h-16 bg-slate-100 rounded-xl animate-pulse" />
                <div className="h-16 bg-slate-100 rounded-xl animate-pulse" />
              </div>
            ) : quickContacts.length === 0 ? (
              <div className="py-10 text-center">
                <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Users className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-navy-900">
                  No emergency contacts saved yet
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                  Add family members, roommates, or a local campus guardian so they are ready during an emergency.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/contacts')}
                  className="mt-4 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                >
                  Add First Contact
                </button>
              </div>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {quickContacts.map((contact) => (
                  <ContactCard key={contact.id} contact={contact} compact />
                ))}
              </div>
            )}
          </div>

          {contacts.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className="tabular-nums">
                Summary: {highCount} High · {mediumCount} Medium · {lowCount} Low
              </span>
              <button
                type="button"
                onClick={() => navigate('/contacts')}
                className="font-semibold text-navy-800 hover:text-navy-900 underline-offset-2 hover:underline"
              >
                View all ({contacts.length})
              </button>
            </div>
          )}
        </section>
      </div>

      {/* D. Safety Overview */}
      <section aria-labelledby="safety-overview-heading">
        <div className="flex items-center justify-between mb-4">
          <h3
            id="safety-overview-heading"
            className="text-base sm:text-lg font-display font-bold text-navy-900"
          >
            Safety Overview
          </h3>
          <button
            type="button"
            onClick={() => navigate('/setup')}
            className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline underline-offset-2"
          >
            Review Safety Setup
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Total Emergency Contacts"
            value={dataLoading ? '...' : contacts.length}
            status={contacts.length > 0 ? 'success' : 'warning'}
            statusText={contacts.length > 0 ? 'Active' : 'Empty'}
            helperText={
              contacts.length > 0
                ? `${highCount} High · ${mediumCount} Medium · ${lowCount} Low priority`
                : 'Add at least one parent, guardian, or close friend.'
            }
          />
          <StatCard
            label="Saved SOS Drafts"
            value={dataLoading ? '...' : drafts.length}
            status={drafts.length > 0 ? 'success' : 'neutral'}
            statusText={drafts.length > 0 ? 'Synced' : 'None yet'}
            helperText={
              drafts.length > 0
                ? 'View, copy, or delete saved drafts in SOS Message Preview.'
                : 'Confirm an SOS draft to store it in your account history.'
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
        title="Prepare Emergency SOS Message?"
        description="You are about to open the SOS Message Preview to draft an urgent message for your emergency contacts."
        notice="Important: SafeZone helps you prepare and copy an emergency message and place direct phone calls. Pressing SOS does not automatically notify emergency responders or send messages on your behalf."
        confirmLabel="Continue to Message Preview"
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
