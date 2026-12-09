import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Edit3,
  FlaskConical,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  WifiOff,
  XCircle,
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
import type {
  DeliveryStatus,
  SosAlertMode,
  SosAlertRecord,
  SosDraft,
  TrustedContact,
} from '../types/safezone';

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sos_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function deliveryStatusBadge(status: DeliveryStatus) {
  switch (status) {
    case 'delivered':
      return {
        label: 'Delivered',
        classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'simulated':
      return {
        label: 'Simulated (Test Mode)',
        classes: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      };
    case 'failed':
      return {
        label: 'Failed',
        classes: 'bg-red-50 text-red-800 border-red-200',
      };
    case 'unavailable':
      return {
        label: 'Provider Unavailable',
        classes: 'bg-amber-50 text-amber-900 border-amber-200',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    default:
      return {
        label: 'Pending',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

function getContactExpectedChannels(
  contact: TrustedContact
): Array<'sms' | 'email'> {
  const channels: Array<'sms' | 'email'> = [];
  if (
    contact.notification_preference === 'sms' ||
    contact.notification_preference === 'both' ||
    contact.notification_preference === 'manual_only'
  ) {
    channels.push('sms');
  }
  if (
    (contact.notification_preference === 'email' ||
      contact.notification_preference === 'both') &&
    Boolean(contact.email)
  ) {
    channels.push('email');
  }
  return channels;
}

export function MessagePreview() {
  const {
    contacts,
    drafts,
    alerts,
    capabilities,
    profile,
    preferences,
    isOffline,
    dataLoading,
    actionLoading,
    saveSosDraft,
    deleteSosDraft,
    createSosAlert,
    cancelSosAlert,
    dispatchSosAlert,
    retrySosAlert,
    deleteSosAlert,
    clearStoredLocations,
    pushToast,
  } = useSafeZone();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const orderedContacts = useMemo(
    () => filterAndSortContacts(contacts, '', 'All', 'custom'),
    [contacts]
  );

  const [mode, setMode] = useState<SosAlertMode>('live');
  const [studentName, setStudentName] = useState(profile.display_name);
  const [situation, setSituation] = useState('I may be facing an emergency situation.');
  const [location, setLocation] = useState('');
  const [includeLocation, setIncludeLocation] = useState(true);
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
  }, [
    contacts,
    preferences.auto_select_high_priority,
    preferences.default_contact_ids,
    selectedIds.length,
  ]);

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
      includeLocation: true,
      includeTimestamp: preferences.include_timestamp_in_draft,
      formattedTime: new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date()),
      tone: preferences.message_template_tone,
    })
  );

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Confirm modal & cancel-window dispatch state
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [schedulingAlert, setSchedulingAlert] = useState(false);
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(0);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const dispatchLockRef = useRef<string | null>(null);

  // Delete confirmations
  const [draftToDelete, setDraftToDelete] = useState<SosDraft | null>(null);
  const [alertToDelete, setAlertToDelete] = useState<SosAlertRecord | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const activeAlert = useMemo(
    () => (activeAlertId ? alerts.find((a) => a.id === activeAlertId) ?? null : null),
    [activeAlertId, alerts]
  );

  // Manage 5-second cancel window countdown & automatic idempotent dispatch
  useEffect(() => {
    if (!activeAlert || activeAlert.status !== 'scheduled') {
      setCountdownSeconds(0);
      return;
    }

    const updateTimer = () => {
      const remainingMs = activeAlert.cancel_deadline - Date.now();
      if (remainingMs <= 0) {
        setCountdownSeconds(0);
        if (dispatchLockRef.current !== activeAlert.id) {
          dispatchLockRef.current = activeAlert.id;
          setDispatchingId(activeAlert.id);
          void dispatchSosAlert(activeAlert.id).finally(() => {
            setDispatchingId(null);
          });
        }
        return false;
      }
      setCountdownSeconds(Math.ceil(remainingMs / 1000));
      return true;
    };

    const stillWaiting = updateTimer();
    if (!stillWaiting) return;

    const interval = window.setInterval(() => {
      const keepGoing = updateTimer();
      if (!keepGoing) {
        window.clearInterval(interval);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [activeAlert, dispatchSosAlert]);

  const selectedContactsList = useMemo(
    () => orderedContacts.filter((c) => selectedIds.includes(c.id)),
    [orderedContacts, selectedIds]
  );

  const unconfiguredLiveWarnings = useMemo(() => {
    if (mode === 'test') return [];
    const warnings: string[] = [];
    for (const c of selectedContactsList) {
      if (c.notification_preference === 'manual_only') {
        warnings.push(`${c.name} is set to Manual Device Only (uses your phone dialer/SMS app).`);
        continue;
      }
      if (
        (c.notification_preference === 'sms' || c.notification_preference === 'both') &&
        !capabilities.smsConfigured
      ) {
        warnings.push(`${c.name} (${c.phone}) requires SMS, which is not configured on this server.`);
      }
      if (
        (c.notification_preference === 'email' || c.notification_preference === 'both') &&
        c.email &&
        !capabilities.emailConfigured
      ) {
        warnings.push(
          `${c.name} (${c.email}) requires Email, which is not configured on this server.`
        );
      }
    }
    return warnings;
  }, [capabilities.emailConfigured, capabilities.smsConfigured, mode, selectedContactsList]);

  const handleGenerateMessage = () => {
    const nextMessage = generateSosMessage({
      studentName: studentName || profile.display_name,
      situation,
      location,
      includeLocation,
      includeTimestamp: preferences.include_timestamp_in_draft,
      formattedTime,
      tone: preferences.message_template_tone,
    });
    setMessageText(nextMessage);
    setFormError(null);
    pushToast({
      variant: 'info',
      title: 'Message draft generated',
      description: 'Review or edit the SOS message before confirming.',
    });
  };

  const handleCopyMessage = async (textToCopy = messageText, key = 'main') => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(key);
      pushToast({
        variant: 'success',
        title: 'Copied to clipboard',
        description: 'You can now paste this message into SMS, WhatsApp, or email.',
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

  const handleRequestBrowserLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationNotice(
        'Geolocation is not supported by this browser. Enter your campus landmark manually or leave location omitted.'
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
        setIncludeLocation(true);
        setMessageText(
          generateSosMessage({
            studentName: studentName || profile.display_name,
            situation,
            location: nextLoc,
            includeLocation: true,
            includeTimestamp: preferences.include_timestamp_in_draft,
            formattedTime,
            tone: preferences.message_template_tone,
          })
        );
        setLocating(false);
        setLocationNotice(
          'Location permission granted once and inserted into your message preview.'
        );
      },
      (err) => {
        setLocating(false);
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was declined.'
            : 'Location could not be determined right now.';
        setLocationNotice(
          `${reason} You can type a landmark manually or continue without location.`
        );
      },
      { timeout: 8000 }
    );
  };

  const handleDeclineLocation = () => {
    setIncludeLocation(false);
    setLocation('');
    setLocationNotice('Location omitted. Your SOS will not include coordinates or street info.');
    setMessageText(
      generateSosMessage({
        studentName: studentName || profile.display_name,
        situation,
        location: '',
        includeLocation: false,
        includeTimestamp: preferences.include_timestamp_in_draft,
        formattedTime,
        tone: preferences.message_template_tone,
      })
    );
  };

  const handleSaveDraftOnly = async () => {
    if (!messageText.trim()) {
      setFormError('Emergency message cannot be empty.');
      return;
    }
    setFormError(null);
    try {
      await saveSosDraft({
        message: messageText.trim(),
        location_text: includeLocation ? location.trim() : '',
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save SOS draft to your account.'
      );
    }
  };

  const handleOpenReviewModal = () => {
    setFormError(null);
    if (!messageText.trim()) {
      setFormError('Emergency message cannot be empty.');
      return;
    }
    if (selectedContactsList.length === 0) {
      setFormError('Select at least one emergency contact before confirming an SOS.');
      return;
    }
    setConfirmModalOpen(true);
  };

  const handleConfirmScheduleSos = async () => {
    setSchedulingAlert(true);
    setFormError(null);
    try {
      const idempotencyKey = makeIdempotencyKey();
      const created = await createSosAlert({
        idempotency_key: idempotencyKey,
        mode,
        message: messageText.trim(),
        recipient_ids: selectedContactsList.map((c) => c.id),
        location_included: includeLocation && Boolean(location.trim()),
        location_summary: includeLocation ? location.trim() : '',
      });
      setConfirmModalOpen(false);
      setActiveAlertId(created.id);
    } catch (err) {
      setConfirmModalOpen(false);
      setFormError(
        err instanceof Error ? err.message : 'Unable to schedule SOS alert.'
      );
    } finally {
      setSchedulingAlert(false);
    }
  };

  const handleCancelActiveAlert = async () => {
    if (!activeAlert) return;
    setCancellingId(activeAlert.id);
    try {
      await cancelSosAlert(activeAlert.id);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cancel failed',
        description:
          err instanceof Error ? err.message : 'Unable to cancel scheduled alert.',
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleRetryAlert = async (alertId: string) => {
    try {
      const updated = await retrySosAlert(alertId);
      setActiveAlertId(updated.id);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Retry failed',
        description:
          err instanceof Error ? err.message : 'Unable to retry failed deliveries.',
      });
    }
  };

  const modalRecipientSummary = selectedContactsList
    .map((c) => {
      const ch = getContactExpectedChannels(c).map((x) => x.toUpperCase()).join('+');
      return `${c.name} (${c.relationship}${ch ? ` via ${ch}` : ''})`;
    })
    .join(', ');

  const modalNotice = [
    mode === 'test'
      ? 'MODE: ISOLATED TEST SIMULATION — No real SMS or emails will be sent to your contacts.'
      : 'MODE: LIVE SERVER DELIVERY — Scheduled with a 5-second cancel window before contacting configured providers.',
    `RECIPIENTS (${selectedContactsList.length}): ${modalRecipientSummary}`,
    `LOCATION: ${
      includeLocation && location.trim()
        ? `Included (${location.trim()})`
        : 'Not included'
    }`,
    `MESSAGE:\n${messageText.trim()}`,
  ].join('\n\n');

  const isTestMode = mode === 'test';

  return (
    <div className="space-y-8">
      {/* Header & Provider Disclosure */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-navy-900">
            SOS Alert & Message Center
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Review recipients, decide whether to include location, confirm with a 5-second cancel window, or test safely in Isolated Test Mode.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-600 tabular-nums whitespace-nowrap">
          <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
          <span>{formattedTime}</span>
        </div>
      </div>

      {/* Honest Provider Capabilities Disclosure */}
      <section
        aria-label="Delivery capabilities and limitations"
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-display font-bold text-navy-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-navy-700" aria-hidden="true" />
            <span>What This Server Can Deliver Automatically</span>
          </h3>
          <Link
            to="/privacy"
            className="text-xs font-semibold text-navy-700 hover:underline"
          >
            What SOS Sends & Privacy Notice
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-semibold text-navy-900">SMS Alerts</p>
            <p
              className={`mt-1 font-medium ${
                capabilities.smsConfigured ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {capabilities.smsConfigured
                ? `Configured (${capabilities.smsProvider})`
                : 'Not configured on server'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-semibold text-navy-900">Email Alerts</p>
            <p
              className={`mt-1 font-medium ${
                capabilities.emailConfigured ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {capabilities.emailConfigured
                ? `Configured (${capabilities.emailProvider})`
                : 'Not configured on server'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-semibold text-navy-900">Push Notifications</p>
            <p className="mt-1 font-medium text-slate-600">
              Not available in this build
            </p>
          </div>

          <div className="p-3 rounded-xl bg-red-50 border border-red-200">
            <p className="font-semibold text-red-900">Police / 911 / 112</p>
            <p className="mt-1 font-medium text-red-800">
              Not connected — call local emergency services directly
            </p>
          </div>
        </div>
      </section>

      {/* Active Alert Countdown / Per-Recipient Delivery Status Panel */}
      {activeAlert && (
        <section
          aria-live="polite"
          className={`rounded-2xl p-6 space-y-5 border ${
            activeAlert.mode === 'test'
              ? 'bg-indigo-50/40 border-indigo-200'
              : activeAlert.status === 'cancelled'
              ? 'bg-slate-50 border-slate-200'
              : activeAlert.status === 'completed'
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-white border-red-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                    activeAlert.mode === 'test'
                      ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
                      : 'bg-red-100 text-red-900 border-red-200'
                  }`}
                >
                  {activeAlert.mode === 'test'
                    ? 'TEST MODE SIMULATION — NO REAL CONTACTS NOTIFIED'
                    : 'LIVE SOS ALERT'}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  Created {new Date(activeAlert.created_at).toLocaleTimeString()}
                </span>
              </div>

              <h3 className="text-lg font-display font-bold text-navy-900">
                {activeAlert.status === 'scheduled' &&
                  `Sending ${activeAlert.mode === 'test' ? 'Test Simulation' : 'SOS Alert'} in ${countdownSeconds}s...`}
                {activeAlert.status === 'dispatching' &&
                  'Dispatching through configured providers...'}
                {activeAlert.status === 'cancelled' &&
                  'SOS Alert Cancelled Before Sending'}
                {activeAlert.status === 'completed' &&
                  (activeAlert.mode === 'test'
                    ? 'Test Simulation Completed (No Real Messages Sent)'
                    : 'SOS Alert Dispatched to Providers')}
                {activeAlert.status === 'partial_failure' &&
                  'Partially Delivered — Check Failed Recipients & Use Manual Fallbacks'}
                {activeAlert.status === 'failed' &&
                  'Provider Delivery Failed — Use Manual Call/SMS Below'}
                {activeAlert.status === 'unavailable' &&
                  'No Automated Provider Configured — Use Manual Device Actions Below'}
              </h3>

              <p className="text-xs sm:text-sm text-slate-600">
                {activeAlert.status === 'scheduled'
                  ? 'Press Cancel SOS Send now to abort before any provider is contacted.'
                  : activeAlert.location_included
                  ? `Location included: ${activeAlert.location_summary}`
                  : 'Location was not included in this alert.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activeAlert.status === 'scheduled' && (
                <button
                  type="button"
                  onClick={() => void handleCancelActiveAlert()}
                  disabled={cancellingId === activeAlert.id}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
                >
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {cancellingId === activeAlert.id
                      ? 'Cancelling...'
                      : `Cancel SOS Send (${countdownSeconds}s)`}
                  </span>
                </button>
              )}

              {activeAlert.mode === 'live' &&
                activeAlert.deliveries.some(
                  (d) => d.status === 'failed' || d.status === 'unavailable'
                ) && (
                  <button
                    type="button"
                    onClick={() => void handleRetryAlert(activeAlert.id)}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Retry Failed Deliveries</span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => setActiveAlertId(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Dismiss Panel
              </button>
            </div>
          </div>

          {/* Per-recipient status table */}
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {activeAlert.deliveries.map((d) => {
              const badge = deliveryStatusBadge(d.status);
              return (
                <div
                  key={d.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-navy-900">
                        {d.recipient_name}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({d.recipient_relationship})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] uppercase">
                        {d.channel}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-500 mt-0.5 break-all">
                      {d.recipient_target}
                    </p>
                    {d.error_message && (
                      <p className="text-xs text-red-700 mt-1">{d.error_message}</p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      Attempts: {d.attempts} · Updated{' '}
                      {new Date(d.updated_at).toLocaleTimeString()}
                      {d.provider_message_id ? ` · Ref: ${d.provider_message_id}` : ''}
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border self-start sm:self-center whitespace-nowrap ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Manual Device Fallbacks for Selected Contacts */}
          {activeAlert.status !== 'scheduled' && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-display font-bold text-navy-900">
                    Manual Device Fallbacks
                  </h4>
                  <p className="text-xs text-slate-500">
                    Call directly, open your device SMS/WhatsApp app, or copy the exact message text.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(activeAlert.message, 'active-alert')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                  >
                    {copiedId === 'active-alert' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === 'active-alert' ? 'Copied' : 'Copy Alert Message'}
                    </span>
                  </button>
                  {canWebShare && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare(activeAlert.message)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold"
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Share via Device</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {selectedContactsList.map((contact) => (
                  <div
                    key={contact.id}
                    className="p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-navy-900 truncate">
                        {contact.name} ({contact.relationship})
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">{contact.phone}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={formatTelHref(contact.phone)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                      >
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>Call</span>
                      </a>
                      <a
                        href={formatSmsHref(contact.phone, activeAlert.message)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold"
                      >
                        <MessageSquare className="w-3 h-3" aria-hidden="true" />
                        <span>SMS App</span>
                      </a>
                      <a
                        href={formatWhatsAppHref(activeAlert.message, contact.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Mode Switcher: Live vs Isolated Test Mode */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-display font-bold text-navy-900">
              Alert Mode Selection
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Choose <strong>Live SOS Delivery</strong> for real emergency notifications, or <strong>Isolated Test Mode</strong> to verify the workflow safely without notifying anyone.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="SOS Mode"
            className="inline-flex rounded-xl bg-slate-100 p-1 self-start md:self-auto shrink-0"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'live'}
              onClick={() => setMode('live')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'live'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-navy-900'
              }`}
            >
              Live Delivery Mode
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'test'}
              onClick={() => setMode('test')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'test'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-navy-900'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Isolated Test Mode</span>
            </button>
          </div>
        </div>

        {isTestMode && (
          <div className="mt-4 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-start gap-2.5 leading-relaxed">
            <FlaskConical className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Isolated Test Mode Active:</strong> Confirming creates a simulated alert record marked <span className="font-mono">simulated</span> with a 5-second cancel window. It will never call Twilio, Resend, SMTP, or real contacts.
            </span>
          </div>
        )}
      </section>

      {/* Main Composer & Ordered Recipient Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Message & Explicit Location Setup */}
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
                placeholder="e.g., Feeling unsafe walking back to dorm"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-navy-900 focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
              />
            </div>
          </div>

          {/* Upfront Location Permission Explanation & Controls */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-navy-700" aria-hidden="true" />
                <span className="text-sm font-semibold text-navy-900">
                  Optional Location Sharing
                </span>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-navy-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLocation}
                  onChange={(e) => setIncludeLocation(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-navy-900"
                />
                <span>Include location in SOS</span>
              </label>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              SafeZone never collects your location in the background. You can share your browser GPS coordinates once, enter a building/street manually, or decline location sharing completely.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRequestBrowserLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-navy-900 transition-colors disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MapPin className="w-3.5 h-3.5" />
                )}
                <span>
                  {locating ? 'Requesting Permission...' : 'Allow Location Once'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDeclineLocation}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
              >
                Decline / Omit Location
              </button>
            </div>

            {includeLocation && (
              <div>
                <label htmlFor="sos-location-input" className="sr-only">
                  Manual location or landmark
                </label>
                <input
                  id="sos-location-input"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Enter landmark, hostel block, or street manually..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:border-navy-700"
                />
              </div>
            )}

            {locationNotice && (
              <p className="text-xs text-navy-800 bg-navy-50 border border-navy-100 rounded-lg px-3 py-2">
                {locationNotice}
              </p>
            )}
          </div>

          {/* Composer Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleGenerateMessage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Regenerate Message</span>
            </button>

            <button
              type="button"
              onClick={() => textareaRef.current?.focus()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Text</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyMessage(messageText, 'main')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              {copiedId === 'main' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedId === 'main' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Message Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="sos-message-textarea"
                className="block text-sm font-medium text-slate-700"
              >
                SOS Message Content
              </label>
              <span className="text-xs text-slate-500 tabular-nums">
                {messageText.length}/2000
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id="sos-message-textarea"
              rows={7}
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                setFormError(null);
              }}
              className="w-full p-4 rounded-xl border border-slate-300 text-sm text-navy-900 leading-relaxed focus:outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15"
            />
          </div>

          {unconfiguredLiveWarnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Provider Notice for Live Mode</span>
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {unconfiguredLiveWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <p className="pt-1">
                Unconfigured channels will honestly show as <strong>Provider Unavailable</strong>, and manual device fallbacks (Call / SMS App / WhatsApp) will appear immediately.
              </p>
            </div>
          )}

          {isOffline && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                You appear offline. Server delivery and saving require an internet connection, so use Copy, Call, or your device SMS app below for immediate local action.
              </span>
            </div>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </p>
          )}

          {/* Action Footer */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleSaveDraftOnly()}
              disabled={actionLoading || isOffline}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save as Draft Only</span>
            </button>

            <button
              type="button"
              onClick={handleOpenReviewModal}
              disabled={actionLoading || schedulingAlert || isOffline}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                isTestMode
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {isTestMode ? (
                <FlaskConical className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isTestMode ? 'Review & Run Test Simulation' : 'Review & Confirm Live SOS'}
              </span>
            </button>
          </div>
        </section>

        {/* Right: Ordered Recipient Selector */}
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
                Select SOS Recipients
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {selectedContactsList.length} of {contacts.length} selected (in contact order)
              </p>
            </div>

            {contacts.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === contacts.length
                      ? []
                      : orderedContacts.map((c) => c.id)
                  )
                }
                className="text-xs font-semibold text-navy-700 hover:text-navy-900"
              >
                {selectedIds.length === contacts.length ? 'Clear All' : 'Select All'}
              </button>
            )}
          </div>

          {orderedContacts.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-navy-900">
                No emergency contacts saved
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Add at least one trusted emergency contact before sending or testing an SOS alert.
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
              {orderedContacts.map((contact, idx) => {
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
                          #{idx + 1} {contact.name}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          {contact.relationship}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {contact.phone}
                        {contact.email ? ` · ${contact.email}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                        {contact.notification_preference === 'email' && (
                          <Mail className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>
                          Preference:{' '}
                          {contact.notification_preference === 'both'
                            ? 'SMS & Email'
                            : contact.notification_preference === 'manual_only'
                            ? 'Manual Call/SMS'
                            : contact.notification_preference.toUpperCase()}{' '}
                          · {contact.priority} Priority
                        </span>
                      </p>
                    </div>
                  </label>
                );
              })}

              <div className="pt-1 text-right">
                <Link
                  to="/contacts"
                  className="text-xs font-semibold text-navy-700 hover:underline"
                >
                  Change contact order or notification preferences →
                </Link>
              </div>
            </div>
          )}

          {/* Direct quick call/SMS shortcuts even before sending */}
          {selectedContactsList.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-600">
                Immediate Device Shortcuts (Selected)
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedContactsList.slice(0, 2).map((c) => (
                  <a
                    key={c.id}
                    href={formatTelHref(c.phone)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-800 text-xs font-semibold"
                  >
                    <Phone className="w-3 h-3" aria-hidden="true" />
                    <span>Call {c.name.split(' ')[0]}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Recent SOS Alert Records */}
      <section
        aria-labelledby="recent-alerts-heading"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3
              id="recent-alerts-heading"
              className="text-base sm:text-lg font-display font-bold text-navy-900"
            >
              SOS Alert History & Delivery Logs ({alerts.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Audit trail of live alerts, test simulations, cancellations, and per-recipient delivery outcomes.
            </p>
          </div>

          {alerts.some((a) => a.location_included) ||
          drafts.some((d) => Boolean(d.location_text)) ? (
            <button
              type="button"
              onClick={() => void clearStoredLocations()}
              disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Clear Stored Locations
            </button>
          ) : null}
        </div>

        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No SOS alerts or test simulations recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.map((record) => (
              <article key={record.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold border ${
                        record.mode === 'test'
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : 'bg-red-50 text-red-800 border-red-200'
                      }`}
                    >
                      {record.mode === 'test' ? 'Test Simulation' : 'Live SOS'}
                    </span>
                    <span className="px-2 py-0.5 rounded font-semibold bg-slate-100 text-slate-800 capitalize">
                      {record.status.replace('_', ' ')}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {new Date(record.created_at).toLocaleString()}
                    </span>
                    <span className="text-slate-600">
                      · {record.location_included ? `Location: ${record.location_summary}` : 'Location omitted'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {record.mode === 'live' &&
                      record.deliveries.some(
                        (d) => d.status === 'failed' || d.status === 'unavailable'
                      ) && (
                        <button
                          type="button"
                          onClick={() => void handleRetryAlert(record.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-navy-900"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => setAlertToDelete(record)}
                      aria-label="Delete alert record"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-navy-900 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
                  {record.message}
                </p>

                <div className="flex flex-wrap gap-2">
                  {record.deliveries.map((d) => {
                    const badge = deliveryStatusBadge(d.status);
                    return (
                      <div
                        key={d.id}
                        className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1.5 ${badge.classes}`}
                      >
                        <span className="font-semibold">{d.recipient_name}</span>
                        <span className="uppercase font-mono text-[10px]">({d.channel})</span>
                        <span>— {badge.label}</span>
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Saved SOS Drafts */}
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
              Reusable emergency message templates saved to your account
            </p>
          </div>
        </div>

        {dataLoading && drafts.length === 0 ? (
          <div className="h-20 bg-slate-100 rounded-xl animate-pulse" />
        ) : drafts.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No saved SOS drafts yet. Click Save as Draft Only above to keep reusable templates.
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyMessage(draft.message, draft.id)}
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
                      setMessageText(draft.message);
                      if (draft.location_text) {
                        setLocation(draft.location_text);
                        setIncludeLocation(true);
                      }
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

      {/* Deliberate SOS Review & Confirm Modal */}
      <ConfirmationModal
        isOpen={confirmModalOpen}
        variant={isTestMode ? 'primary' : 'emergency'}
        loading={schedulingAlert}
        title={
          isTestMode
            ? 'Confirm Isolated Test SOS Simulation?'
            : 'Confirm Live Emergency SOS Alert?'
        }
        description={
          isTestMode
            ? 'This starts a 5-second cancel window before recording a simulated test alert. No real messages will be sent.'
            : 'This starts a 5-second cancel window before dispatching your SOS message to configured delivery providers.'
        }
        notice={modalNotice}
        confirmLabel={
          isTestMode ? 'Start 5s Test Window' : 'Start 5s SOS Send Window'
        }
        cancelLabel="Back to Edit"
        onCancel={() => setConfirmModalOpen(false)}
        onConfirm={() => void handleConfirmScheduleSos()}
      />

      {/* Delete Draft Confirmation */}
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

      {/* Delete Alert Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(alertToDelete)}
        variant="danger"
        loading={actionLoading}
        title="Delete SOS Alert Record?"
        description="This permanently removes this SOS alert and its delivery history from your account."
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        onCancel={() => setAlertToDelete(null)}
        onConfirm={async () => {
          if (alertToDelete) {
            if (activeAlertId === alertToDelete.id) setActiveAlertId(null);
            await deleteSosAlert(alertToDelete.id);
            setAlertToDelete(null);
          }
        }}
      />
    </div>
  );
}
