import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSafeZone } from '../context/SafeZoneContext';
import {
  filterAndSortContacts,
  formatSmsHref,
  formatTelHref,
  formatWhatsAppHref,
  generateSosMessage,
} from '../utils/safezoneLogic';
import { ConfirmationModal } from '../components/ConfirmationModal';
import type { SosDraft } from '../types/safezone';

export function MessagePreview() {
  const {
    contacts,
    drafts,
    profile,
    preferences,
    dataLoading,
    actionLoading,
    saveSosDraft,
    deleteSosDraft,
    pushToast,
  } = useSafeZone();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const sortedContacts = useMemo(
    () => filterAndSortContacts(contacts, ''),
    [contacts]
  );

  const [studentName, setStudentName] = useState(profile.display_name);
  const [situation, setSituation] = useState('I may be facing an emergency situation.');
  const [location, setLocation] = useState('');
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preferences.default_contact_ids.length > 0) {
      return preferences.default_contact_ids.filter((id) =>
        contacts.some((c) => c.id === id)
      );
    }
    if (preferences.auto_select_high_priority) {
      return contacts.filter((c) => c.priority === 'High').map((c) => c.id);
    }
    return [];
  });

  useEffect(() => {
    if (profile.display_name && !studentName) {
      setStudentName(profile.display_name);
    }
  }, [profile.display_name, studentName]);

  useEffect(() => {
    if (contacts.length > 0 && selectedIds.length === 0) {
      if (preferences.default_contact_ids.length > 0) {
        setSelectedIds(
          preferences.default_contact_ids.filter((id) =>
            contacts.some((c) => c.id === id)
          )
        );
      } else if (preferences.auto_select_high_priority) {
        setSelectedIds(
          contacts.filter((c) => c.priority === 'High').map((c) => c.id)
        );
      }
    }
  }, [contacts, preferences.auto_select_high_priority, preferences.default_contact_ids, selectedIds.length]);

  const formattedTime = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(currentTime),
    [currentTime]
  );

  const [messageText, setMessageText] = useState(() =>
    generateSosMessage({
      studentName: profile.display_name,
      situation: 'I may be facing an emergency situation.',
      location: '',
      includeTimestamp: preferences.include_timestamp_in_draft,
      formattedTime: new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date()),
      tone: preferences.message_template_tone,
    })
  );

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmedDraft, setConfirmedDraft] = useState<{
    message: string;
    location: string;
    confirmedAt: string;
    recipientIds: string[];
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [draftToDelete, setDraftToDelete] = useState<SosDraft | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const handleGenerateMessage = () => {
    const nextMessage = generateSosMessage({
      studentName: studentName || profile.display_name,
      situation,
      location,
      includeTimestamp: preferences.include_timestamp_in_draft,
      formattedTime,
      tone: preferences.message_template_tone,
    });
    setMessageText(nextMessage);
    setConfirmedDraft(null);
    setFormError(null);
    pushToast({
      variant: 'info',
      title: 'Message draft generated',
      description: 'Review or customize the message before saving.',
    });
  };

  const handleEditMessage = () => {
    setConfirmedDraft(null);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const handleCopyMessage = async (textToCopy = messageText, key = 'main') => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(key);
      pushToast({
        variant: 'success',
        title: 'Copied to clipboard',
        description: 'You can now paste this emergency message into SMS or WhatsApp.',
      });
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      pushToast({
        variant: 'error',
        title: 'Clipboard unavailable',
        description: 'Please select and copy the message text manually.',
      });
    }
  };

  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async (textToShare: string) => {
    if (!canWebShare) return;
    try {
      await navigator.share({
        title: 'Emergency SOS Message',
        text: textToShare,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      pushToast({
        variant: 'error',
        title: 'Share unavailable',
        description: 'Use Copy Message, WhatsApp, or Open SMS App below instead.',
      });
    }
  };

  const handleToggleContact = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setFormError(null);
  };

  // Explicit user-initiated Geolocation API request only (never silent/background)
  const handleRequestBrowserLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationNotice(
        'Geolocation is not supported by this browser. Please enter your location manually.'
      );
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = `${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`;
        const nextLoc = `Coordinates: ${coords}`;
        setLocation(nextLoc);
        setMessageText(
          generateSosMessage({
            studentName: studentName || profile.display_name,
            situation,
            location: nextLoc,
            includeTimestamp: preferences.include_timestamp_in_draft,
            formattedTime,
            tone: preferences.message_template_tone,
          })
        );
        setLocating(false);
        setLocationNotice(
          'Browser location permission granted and inserted into your draft preview.'
        );
      },
      (err) => {
        setLocating(false);
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied.'
            : 'Location is currently unavailable.';
        setLocationNotice(
          `${reason} Please enter your building, street, or campus landmark manually.`
        );
      },
      { timeout: 8000 }
    );
  };

  const handleConfirmMessage = async () => {
    if (!messageText.trim()) {
      setFormError('Emergency message cannot be empty.');
      return;
    }

    setFormError(null);
    try {
      const saved = await saveSosDraft({
        message: messageText.trim(),
        location_text: location.trim(),
      });

      setConfirmedDraft({
        message: saved.message,
        location: saved.location_text,
        confirmedAt: new Intl.DateTimeFormat('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(saved.created_at)),
        recipientIds: selectedIds,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save SOS draft to your account.'
      );
    }
  };

  const selectedContactsList = sortedContacts.filter((c) =>
    (confirmedDraft ? confirmedDraft.recipientIds : selectedIds).includes(c.id)
  );

  return (
    <div className="space-y-8">
      {confirmedDraft ? (
        <div className="max-w-3xl mx-auto space-y-6">
          <section
            aria-live="polite"
            className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8"
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-emerald-700">
                  Draft Saved to Account
                </span>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900 mt-0.5">
                  Your Emergency Message Draft Is Ready
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  You have confirmed this emergency message draft and saved it to your SafeZone history.{' '}
                  <strong className="font-semibold text-navy-900">
                    SafeZone has not sent this message automatically or contacted police or emergency services.
                  </strong>{' '}
                  Choose how to share it below or call your emergency contacts directly.
                </p>
              </div>
            </div>

            <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200">
                <span className="text-xs font-semibold text-slate-600">
                  Saved Draft Text
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {confirmedDraft.confirmedAt}
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm text-navy-900 leading-relaxed">
                {confirmedDraft.message}
              </pre>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleCopyMessage(confirmedDraft.message, 'confirmed')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {copiedId === 'confirmed' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copiedId === 'confirmed' ? 'Copied to Clipboard' : 'Copy Message'}
                </span>
              </button>

              <a
                href={formatWhatsAppHref(confirmedDraft.message)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Share via WhatsApp</span>
              </a>

              {canWebShare && (
                <button
                  type="button"
                  onClick={() => handleNativeShare(confirmedDraft.message)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>Share via Device</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleEditMessage}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Edit3 className="w-4 h-4" />
                <span>Create Another / Edit Draft</span>
              </button>

              <Link
                to="/"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-navy-700 hover:text-navy-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Back to Dashboard
              </Link>
            </div>
          </section>

          {/* Direct Call, WhatsApp & SMS Shortcuts for Selected Contacts */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h3 className="text-base font-display font-bold text-navy-900">
              Reach Selected Emergency Contacts ({selectedContactsList.length})
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Explicitly call, message on WhatsApp, or open your device SMS app to send your saved draft.
            </p>

            {selectedContactsList.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">
                No contacts were selected for this draft.{' '}
                <Link to="/contacts" className="text-navy-800 font-semibold underline">
                  Manage Emergency Contacts
                </Link>
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {selectedContactsList.map((contact) => (
                  <div
                    key={contact.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div>
                      <p className="text-sm font-semibold text-navy-900">
                        {contact.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {contact.phone} · {contact.priority} Priority
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={formatTelHref(contact.phone)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Call Now</span>
                      </a>
                      <a
                        href={formatWhatsAppHref(confirmedDraft.message, contact.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                      <a
                        href={formatSmsHref(contact.phone, confirmedDraft.message)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open SMS App</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
                SOS Message Preview
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Prepare, customize, and save an emergency message draft to your account.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 text-xs text-slate-600 tabular-nums whitespace-nowrap">
              <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>{formattedTime}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Message Composer */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sos-student-name"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Student Name
                  </label>
                  <input
                    id="sos-student-name"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sos-situation-input"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Emergency Situation
                  </label>
                  <input
                    id="sos-situation-input"
                    type="text"
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                    placeholder="e.g., Feeling unsafe walking back to hostel"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="sos-location-input"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Current Location
                  </label>
                  <button
                    type="button"
                    onClick={handleRequestBrowserLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-navy-900 transition-colors disabled:opacity-60"
                  >
                    {locating ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <MapPin className="w-3 h-3" />
                    )}
                    <span>
                      {locating ? 'Requesting...' : 'Use Browser Location'}
                    </span>
                  </button>
                </div>

                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="sos-location-input"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Type location manually or click Use Browser Location"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                  />
                </div>
              </div>

              {locationNotice && (
                <p className="text-xs text-slate-700 bg-navy-50 border border-navy-100 rounded-lg px-3 py-2">
                  {locationNotice}
                </p>
              )}

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateMessage}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Generate Message</span>
                </button>

                <button
                  type="button"
                  onClick={handleEditMessage}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Message</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyMessage(messageText, 'main')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                >
                  {copiedId === 'main' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedId === 'main' ? 'Copied' : 'Copy Message'}</span>
                </button>
              </div>

              {/* Emergency Message Textarea */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="sos-message-textarea"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Emergency Message Draft
                  </label>
                  <span className="text-xs text-slate-500">
                    Editable before saving
                  </span>
                </div>
                <textarea
                  ref={textareaRef}
                  id="sos-message-textarea"
                  rows={8}
                  value={messageText}
                  onChange={(e) => {
                    setMessageText(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full p-4 rounded-xl border border-slate-300 text-sm text-navy-900 leading-relaxed focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {formError}
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Confirming saves this draft to your account without sending any automatic messages.
                </p>
                <button
                  type="button"
                  onClick={handleConfirmMessage}
                  disabled={actionLoading}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {actionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {actionLoading ? 'Saving Draft...' : 'Confirm & Save Draft'}
                  </span>
                </button>
              </div>
            </section>

            {/* Right: Emergency Contact Selector */}
            <section
              aria-labelledby="select-contacts-heading"
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3
                    id="select-contacts-heading"
                    className="text-base font-display font-bold text-navy-900"
                  >
                    Select Emergency Contacts
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {selectedIds.length} of {contacts.length} selected
                  </p>
                </div>

                {contacts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === contacts.length
                          ? []
                          : contacts.map((c) => c.id)
                      )
                    }
                    className="text-xs font-semibold text-navy-700 hover:text-navy-900"
                  >
                    {selectedIds.length === contacts.length ? 'Clear All' : 'Select All'}
                  </button>
                )}
              </div>

              {sortedContacts.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-navy-900">
                    No emergency contacts saved
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Add emergency contacts first so you can call or message them immediately.
                  </p>
                  <Link
                    to="/contacts"
                    className="inline-block mt-3 px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
                  >
                    Add Emergency Contacts
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sortedContacts.map((contact) => {
                    const checked = selectedIds.includes(contact.id);
                    return (
                      <label
                        key={contact.id}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-navy-50/70 border-navy-300'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleContact(contact.id)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-navy-900 focus:ring-navy-700"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-navy-900 truncate">
                              {contact.name}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                contact.priority === 'High'
                                  ? 'bg-red-50 text-red-700'
                                  : contact.priority === 'Medium'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {contact.priority}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {contact.phone}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-navy-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Location is only accessed when you explicitly press Use Browser Location. Otherwise, type your landmark manually.
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Previous Saved SOS Drafts (from sos_drafts table) */}
      <section
        aria-labelledby="saved-drafts-heading"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3
              id="saved-drafts-heading"
              className="text-base sm:text-lg font-display font-bold text-navy-900"
            >
              Saved SOS Drafts ({drafts.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Previous emergency message drafts saved to your account
            </p>
          </div>
        </div>

        {dataLoading && drafts.length === 0 ? (
          <div className="h-20 bg-slate-100 rounded-xl animate-pulse" />
        ) : drafts.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No saved SOS drafts yet. Confirm a message above to save it here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {drafts.map((draft) => (
              <article
                key={draft.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span>{new Date(draft.created_at).toLocaleString()}</span>
                    {draft.location_text && (
                      <>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="text-navy-800 font-medium">
                          Location: {draft.location_text}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-navy-900 whitespace-pre-wrap leading-relaxed">
                    {draft.message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={formatWhatsAppHref(draft.message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Share saved draft via WhatsApp"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopyMessage(draft.message, draft.id)}
                    aria-label="Copy saved draft"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors"
                  >
                    {copiedId === draft.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === draft.id ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedDraft(null);
                      setMessageText(draft.message);
                      if (draft.location_text) setLocation(draft.location_text);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Load
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftToDelete(draft)}
                    aria-label="Delete saved draft"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmationModal
        isOpen={Boolean(draftToDelete)}
        variant="danger"
        loading={actionLoading}
        title="Delete Saved SOS Draft?"
        description="This permanently removes the selected draft from your saved SOS history."
        confirmLabel="Delete Draft"
        cancelLabel="Cancel"
        onCancel={() => setDraftToDelete(null)}
        onConfirm={async () => {
          if (draftToDelete) {
            await deleteSosDraft(draftToDelete.id);
            setDraftToDelete(null);
          }
        }}
      />
    </div>
  );
}
