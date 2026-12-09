import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Lock, MapPin, Save, ShieldCheck, User } from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import type {
  ContactPriority,
  SafetyPreferences,
  StudentProfile,
  TrustedContact,
} from '../types/safezone';
import { filterAndSortContacts, validateProfileInput } from '../utils/safezoneLogic';
import { UserAvatar } from '../components/UserAvatar';

type GeoPermissionState = 'granted' | 'denied' | 'prompt' | 'unavailable';

const PRIORITY_OPTIONS: ContactPriority[] = ['High', 'Medium', 'Low'];

export function SafetySetup() {
  const {
    profile,
    preferences,
    contacts,
    actionLoading,
    updateProfileAndPreferences,
    updateContact,
  } = useSafeZone();

  const [formProfile, setFormProfile] = useState<StudentProfile>(profile);
  const [formPrefs, setFormPrefs] = useState<SafetyPreferences>(preferences);
  const [errors, setErrors] = useState<{
    display_name?: string;
    email?: string;
    phone?: string;
  }>({});
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>('prompt');
  const [updatingContactId, setUpdatingContactId] = useState<string | null>(null);

  useEffect(() => {
    setFormProfile(profile);
  }, [profile]);

  useEffect(() => {
    setFormPrefs(preferences);
  }, [preferences]);

  useEffect(() => {
    let active = true;
    if (!('geolocation' in navigator) || !('permissions' in navigator)) {
      setGeoPermission('geolocation' in navigator ? 'prompt' : 'unavailable');
      return;
    }

    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (!active) return;
        setGeoPermission(status.state as GeoPermissionState);
        status.onchange = () => {
          if (active) setGeoPermission(status.state as GeoPermissionState);
        };
      })
      .catch(() => {
        if (active) setGeoPermission('prompt');
      });

    return () => {
      active = false;
    };
  }, []);

  const sortedContacts = filterAndSortContacts(contacts, '');

  const handleToggleDefaultContact = (id: string) => {
    setFormPrefs((prev) => ({
      ...prev,
      default_contact_ids: prev.default_contact_ids.includes(id)
        ? prev.default_contact_ids.filter((item) => item !== id)
        : [...prev.default_contact_ids, id],
    }));
  };

  const handlePriorityChange = async (
    contact: TrustedContact,
    nextPriority: ContactPriority
  ) => {
    setUpdatingContactId(contact.id);
    try {
      await updateContact(contact.id, {
        name: contact.name,
        relationship: contact.relationship || 'Emergency Contact',
        country_code: contact.country_code || 'IN',
        phone: contact.phone,
        email: contact.email || '',
        notification_preference: contact.notification_preference || 'sms',
        priority: nextPriority,
      });
    } finally {
      setUpdatingContactId(null);
    }
  };

  const handleRequestPermissionExplicitly = () => {
    if (!('geolocation' in navigator)) {
      setGeoPermission('unavailable');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setGeoPermission('granted'),
      () => setGeoPermission('denied'),
      { timeout: 6000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateProfileInput(formProfile);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    try {
      await updateProfileAndPreferences(
        {
          ...formProfile,
          display_name: formProfile.display_name.trim(),
          phone: formProfile.phone.trim(),
          campus_info: formProfile.campus_info.trim(),
        },
        formPrefs
      );
    } catch {
      // Error toast displayed by context
    }
  };

  const permissionBadge =
    geoPermission === 'granted'
      ? { text: 'Granted', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : geoPermission === 'denied'
      ? { text: 'Denied by Browser', style: 'bg-red-50 text-red-700 border-red-200' }
      : geoPermission === 'unavailable'
      ? { text: 'Unavailable', style: 'bg-slate-100 text-slate-700 border-slate-200' }
      : { text: 'Not Granted (Manual Only)', style: 'bg-amber-50 text-amber-800 border-amber-200' };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
            Safety Setup
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Configure your emergency preferences, default emergency contacts, and contact priorities.
          </p>
        </div>

        <button
          type="submit"
          disabled={actionLoading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {actionLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{actionLoading ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>

      {/* 1. PROFILE SUMMARY */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Student Details
            </h3>
          </div>
          <Link
            to="/profile"
            className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
          >
            Open Account Profile
          </Link>
        </div>

        <div className="flex items-center gap-4">
          <UserAvatar
            name={formProfile.display_name || formProfile.email || 'Student'}
            useInitials
            size="lg"
          />
          <div>
            <p className="text-sm font-semibold text-navy-900">
              {formProfile.display_name || 'Student'}
            </p>
            <p className="text-xs text-slate-500">{formProfile.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="setup-full-name"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Student Display Name <span className="text-red-600">*</span>
            </label>
            <input
              id="setup-full-name"
              type="text"
              value={formProfile.display_name}
              onChange={(e) => {
                setFormProfile((prev) => ({ ...prev, display_name: e.target.value }));
                if (errors.display_name) {
                  setErrors((prev) => ({ ...prev, display_name: undefined }));
                }
              }}
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                errors.display_name
                  ? 'border-red-500'
                  : 'border-slate-300 focus:border-navy-700'
              }`}
            />
            {errors.display_name && (
              <p role="alert" className="mt-1 text-xs text-red-600">
                {errors.display_name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="setup-phone"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Student Phone <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              id="setup-phone"
              type="tel"
              value={formProfile.phone}
              onChange={(e) => {
                setFormProfile((prev) => ({ ...prev, phone: e.target.value }));
                if (errors.phone) {
                  setErrors((prev) => ({ ...prev, phone: undefined }));
                }
              }}
              placeholder="e.g., +91 98204 51120"
              className={`w-full px-3.5 py-2.5 rounded-lg border font-mono text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-navy-700/15 ${
                errors.phone
                  ? 'border-red-500'
                  : 'border-slate-300 focus:border-navy-700'
              }`}
            />
            {errors.phone && (
              <p role="alert" className="mt-1 text-xs text-red-600">
                {errors.phone}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="setup-campus"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Campus / Hostel Details <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              id="setup-campus"
              type="text"
              value={formProfile.campus_info}
              onChange={(e) =>
                setFormProfile((prev) => ({ ...prev, campus_info: e.target.value }))
              }
              placeholder="e.g., BTech CSE · North Hostel Block B"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
            />
          </div>
        </div>
      </section>

      {/* 2. EMERGENCY CONTACT SETTINGS & PRIORITIES */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Emergency Contact Priorities & Defaults
            </h3>
          </div>
          <Link
            to="/contacts"
            className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
          >
            Manage Emergency Contacts
          </Link>
        </div>

        <div>
          <p className="text-sm font-medium text-slate-800">
            Default Emergency Contacts & Priority Levels
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Check contacts to pre-select them in the SOS workflow, or update their priority level directly.
          </p>

          {sortedContacts.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No emergency contacts saved yet. Add contacts on the Emergency Contacts page first.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {sortedContacts.map((contact) => {
                const checked = formPrefs.default_contact_ids.includes(contact.id);
                const isUpdating = updatingContactId === contact.id;
                return (
                  <div
                    key={contact.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                      checked
                        ? 'bg-navy-50/70 border-navy-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleDefaultContact(contact.id)}
                        className="w-4 h-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-navy-900 truncate">
                          {contact.name}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            · {contact.relationship || 'Emergency Contact'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                          {contact.phone}
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        htmlFor={`priority-select-${contact.id}`}
                        className="text-xs text-slate-500"
                      >
                        Priority:
                      </label>
                      <select
                        id={`priority-select-${contact.id}`}
                        value={contact.priority}
                        disabled={isUpdating}
                        onChange={(e) =>
                          void handlePriorityChange(
                            contact,
                            e.target.value as ContactPriority
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy-900 focus:outline-none focus:border-navy-700 disabled:opacity-60"
                      >
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <label className="flex items-start gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={formPrefs.auto_select_high_priority}
            onChange={(e) =>
              setFormPrefs((prev) => ({
                ...prev,
                auto_select_high_priority: e.target.checked,
              }))
            }
            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700"
          />
          <div>
            <span className="text-sm font-medium text-slate-800 block">
              Fallback to High-Priority contacts
            </span>
            <span className="text-xs text-slate-500">
              If no default contacts are checked above, automatically select High priority contacts in SOS alerts and drafts.
            </span>
          </div>
        </label>
      </section>

      {/* 3. SAFETY PREFERENCES */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <MapPin className="w-4 h-4 text-navy-700" aria-hidden="true" />
          <h3 className="text-base font-display font-bold text-navy-900">
            Emergency Preferences
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="pref-location-mode"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Location Sharing Preference
            </label>
            <select
              id="pref-location-mode"
              value={formPrefs.location_sharing_preference}
              onChange={(e) =>
                setFormPrefs((prev) => ({
                  ...prev,
                  location_sharing_preference: e.target.value as
                    | 'manual'
                    | 'prompt_browser',
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:border-navy-700"
            >
              <option value="manual">Manual location entry preferred</option>
              <option value="prompt_browser">
                Allow one-click browser location button
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-message-tone"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Message Preparation Format
            </label>
            <select
              id="pref-message-tone"
              value={formPrefs.message_template_tone}
              onChange={(e) =>
                setFormPrefs((prev) => ({
                  ...prev,
                  message_template_tone: e.target.value as 'standard' | 'concise',
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:border-navy-700"
            >
              <option value="standard">Standard detailed SOS message</option>
              <option value="concise">Short SMS-friendly alert</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formPrefs.include_timestamp_in_draft}
              onChange={(e) =>
                setFormPrefs((prev) => ({
                  ...prev,
                  include_timestamp_in_draft: e.target.checked,
                }))
              }
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700"
            />
            <div>
              <span className="text-sm font-medium text-slate-800 block">
                Include current date and time in generated SOS messages
              </span>
              <span className="text-xs text-slate-500">
                Adds the timestamp when generating an SOS alert or draft.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formPrefs.draft_confirmation_alerts}
              onChange={(e) =>
                setFormPrefs((prev) => ({
                  ...prev,
                  draft_confirmation_alerts: e.target.checked,
                }))
              }
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700"
            />
            <div>
              <span className="text-sm font-medium text-slate-800 block">
                Log activity notifications when SOS drafts or alerts are saved
              </span>
              <span className="text-xs text-slate-500">
                Records confirmation entries in your session notification log.
              </span>
            </div>
          </label>
        </div>
      </section>

      {/* 4. PRIVACY AND PERMISSIONS */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <h3 className="text-base font-display font-bold text-navy-900">
              Privacy and Location Permissions
            </h3>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap ${permissionBadge.style}`}
          >
            Location Permission: {permissionBadge.text}
          </span>
        </div>

        <div className="space-y-2.5 text-sm text-slate-600 leading-relaxed">
          <p>
            <strong className="font-semibold text-navy-900">Account-isolated storage:</strong>{' '}
            Your profile, emergency contacts, SOS drafts, and alert history are stored in SafeZone&apos;s server database and scoped strictly to your signed-in account. You can export or delete your data anytime from{' '}
            <Link to="/profile" className="text-navy-800 font-semibold underline">
              Profile
            </Link>
            .
          </p>
          <p>
            <strong className="font-semibold text-navy-900">Location privacy:</strong>{' '}
            SafeZone never collects device coordinates silently or in the background. Location is only requested when you explicitly press the location button and approve sharing; you can always decline and enter a campus landmark manually.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleRequestPermissionExplicitly}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-navy-900 transition-colors"
          >
            Check / Request Browser Location Permission
          </button>
        </div>
      </section>

      <div className="flex justify-end pb-4">
        <button
          type="submit"
          disabled={actionLoading}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {actionLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{actionLoading ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </form>
  );
}
