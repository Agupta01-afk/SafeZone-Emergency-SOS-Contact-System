import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { DEFAULT_PREFERENCES } from '../data/safetyTips';
import { apiService, type AppUser } from '../services/apiService';
import type {
  ActivityNotification,
  ContactPriority,
  NotificationPreference,
  ProviderCapabilities,
  SafetyPreferences,
  SosAlertMode,
  SosAlertRecord,
  SosDraft,
  StudentProfile,
  ToastMessage,
  TrustedContact,
} from '../types/safezone';

export interface ContactInputPayload {
  name: string;
  relationship: string;
  country_code: string;
  phone: string;
  email: string;
  notification_preference: NotificationPreference;
  priority: ContactPriority;
}

interface SafeZoneContextValue {
  user: AppUser | null;
  authLoading: boolean;
  dataLoading: boolean;
  actionLoading: boolean;
  dataError: string | null;
  isOffline: boolean;
  contacts: TrustedContact[];
  profile: StudentProfile;
  preferences: SafetyPreferences;
  drafts: SosDraft[];
  alerts: SosAlertRecord[];
  capabilities: ProviderCapabilities;
  newRecoveryKey: string | null;
  dismissNewRecoveryKey: () => void;
  notifications: ActivityNotification[];
  toasts: ToastMessage[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    name: string;
    email: string;
    password: string;
  }) => Promise<string>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  regenerateRecoveryKey: (currentPassword: string) => Promise<string>;
  requestEmailChange: (newEmail: string, currentPassword: string) => Promise<void>;
  verifyEmailChange: (code: string) => Promise<void>;
  cancelEmailChange: () => Promise<void>;
  deleteAccount: (currentPassword: string, confirmation: string) => Promise<void>;
  refreshData: () => Promise<void>;
  addContact: (input: ContactInputPayload) => Promise<TrustedContact>;
  updateContact: (id: string, input: ContactInputPayload) => Promise<TrustedContact>;
  reorderContacts: (orderedIds: string[]) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  updateProfileAndPreferences: (
    nextProfile: StudentProfile,
    nextPreferences: SafetyPreferences
  ) => Promise<void>;
  saveSosDraft: (input: {
    message: string;
    location_text: string;
  }) => Promise<SosDraft>;
  deleteSosDraft: (id: string) => Promise<void>;
  createSosAlert: (input: {
    idempotency_key: string;
    mode: SosAlertMode;
    message: string;
    recipient_ids: string[];
    location_included: boolean;
    location_summary: string;
  }) => Promise<SosAlertRecord>;
  cancelSosAlert: (alertId: string) => Promise<SosAlertRecord>;
  dispatchSosAlert: (alertId: string) => Promise<SosAlertRecord>;
  retrySosAlert: (alertId: string) => Promise<SosAlertRecord>;
  deleteSosAlert: (alertId: string) => Promise<void>;
  clearStoredLocations: () => Promise<void>;
  markAllNotificationsRead: () => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const EMPTY_PROFILE: StudentProfile = {
  user_id: '',
  display_name: '',
  email: '',
  phone: '',
  campus_info: '',
  use_initials_avatar: false,
  has_recovery_key: false,
  recovery_key_updated_at: null,
  pending_email: null,
  pending_email_expires_at: null,
};

const DEFAULT_CAPABILITIES: ProviderCapabilities = {
  smsConfigured: false,
  smsProvider: null,
  emailConfigured: false,
  emailProvider: null,
  pushConfigured: false,
  emergencyServicesConfigured: false,
  testModeAvailable: true,
  mockProvidersActive: false,
};

const SafeZoneContext = createContext<SafeZoneContextValue | null>(null);

export function SafeZoneProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [profile, setProfile] = useState<StudentProfile>(EMPTY_PROFILE);
  const [preferences, setPreferences] =
    useState<SafetyPreferences>(DEFAULT_PREFERENCES);
  const [drafts, setDrafts] = useState<SosDraft[]>([]);
  const [alerts, setAlerts] = useState<SosAlertRecord[]>([]);
  const [capabilities, setCapabilities] =
    useState<ProviderCapabilities>(DEFAULT_CAPABILITIES);
  const [newRecoveryKey, setNewRecoveryKey] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<ActivityNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts([{ ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4000);
    },
    [dismissToast]
  );

  const appendNotification = useCallback((title: string, description: string) => {
    const entry: ActivityNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title,
      description,
      created_at: new Date().toISOString(),
      read: false,
    };
    setNotifications((prev) => [entry, ...prev].slice(0, 12));
  }, []);

  const clearUserData = useCallback(() => {
    setContacts([]);
    setProfile(EMPTY_PROFILE);
    setPreferences(DEFAULT_PREFERENCES);
    setDrafts([]);
    setAlerts([]);
    setNewRecoveryKey(null);
    setNotifications([]);
    setDataError(null);
  }, []);

  const loadUserWorkspace = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const workspace = await apiService.fetchWorkspace();
      setProfile(workspace.profile);
      setPreferences(workspace.preferences);
      setContacts(workspace.contacts);
      setDrafts(workspace.drafts);
      setAlerts(workspace.alerts);
      setCapabilities(workspace.capabilities);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to load your SafeZone data.';
      setDataError(msg);
      pushToast({
        variant: 'error',
        title: 'Sync error',
        description: msg,
      });
    } finally {
      setDataLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    let mounted = true;
    apiService
      .getSession()
      .then((sessionUser) => {
        if (!mounted) return;
        setUser(sessionUser);
        setAuthLoading(false);
        if (sessionUser) {
          void loadUserWorkspace();
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setAuthLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [loadUserWorkspace]);

  const refreshData = useCallback(async () => {
    if (!user) return;
    await loadUserWorkspace();
  }, [loadUserWorkspace, user]);

  const refreshSession = useCallback(async () => {
    const renewed = await apiService.refreshSession();
    setUser(renewed);
    pushToast({
      variant: 'info',
      title: 'Session renewed',
      description: 'Your sign-in session has been extended.',
    });
  }, [pushToast]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setActionLoading(true);
      try {
        const loggedInUser = await apiService.signIn({ email, password });
        setToasts([]);
        setUser(loggedInUser);
        await loadUserWorkspace();
      } finally {
        setActionLoading(false);
      }
    },
    [loadUserWorkspace]
  );

  const signUp = useCallback(
    async (params: { name: string; email: string; password: string }) => {
      setActionLoading(true);
      try {
        const { user: registeredUser, recoveryKey } = await apiService.signUp(params);
        setToasts([]);
        setUser(registeredUser);
        setNewRecoveryKey(recoveryKey);
        await loadUserWorkspace();
        return recoveryKey;
      } finally {
        setActionLoading(false);
      }
    },
    [loadUserWorkspace]
  );

  const signOut = useCallback(async () => {
    setActionLoading(true);
    try {
      await apiService.signOut();
      setUser(null);
      clearUserData();
      pushToast({
        variant: 'info',
        title: 'Signed out',
        description: 'You have been securely logged out.',
      });
    } finally {
      setActionLoading(false);
    }
  }, [clearUserData, pushToast]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      setActionLoading(true);
      try {
        await apiService.changePassword({ currentPassword, newPassword });
        pushToast({
          variant: 'success',
          title: 'Password updated',
          description: 'Your account password has been changed and other sessions signed out.',
        });
      } finally {
        setActionLoading(false);
      }
    },
    [pushToast]
  );

  const regenerateRecoveryKey = useCallback(
    async (currentPassword: string) => {
      setActionLoading(true);
      try {
        const result = await apiService.regenerateRecoveryKey(currentPassword);
        setNewRecoveryKey(result.recoveryKey);
        setProfile((prev) => ({
          ...prev,
          has_recovery_key: true,
          recovery_key_updated_at: result.updatedAt,
        }));
        appendNotification(
          'Recovery key rotated',
          'A new single-use personal recovery key was generated for your account.'
        );
        pushToast({
          variant: 'success',
          title: 'New recovery key created',
          description: 'Store this key offline in a safe place—it is shown only once.',
        });
        return result.recoveryKey;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast]
  );

  const requestEmailChange = useCallback(
    async (newEmail: string, currentPassword: string) => {
      setActionLoading(true);
      try {
        const res = await apiService.requestEmailChange({ newEmail, currentPassword });
        setProfile((prev) => ({
          ...prev,
          pending_email: res.pending_email,
          pending_email_expires_at: res.expires_at,
        }));
        pushToast({
          variant: 'info',
          title: 'Verification code sent',
          description: `Check ${res.pending_email} for your 6-digit verification code.`,
        });
      } finally {
        setActionLoading(false);
      }
    },
    [pushToast]
  );

  const verifyEmailChange = useCallback(
    async (code: string) => {
      setActionLoading(true);
      try {
        const res = await apiService.verifyEmailChange(code);
        setUser((prev) => (prev ? { ...prev, email: res.email } : prev));
        setProfile((prev) => ({
          ...prev,
          email: res.email,
          pending_email: null,
          pending_email_expires_at: null,
        }));
        appendNotification('Email updated', `Verified new sign-in email ${res.email}.`);
        pushToast({
          variant: 'success',
          title: 'Email verified and updated',
          description: `Your active sign-in email is now ${res.email}.`,
        });
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast]
  );

  const cancelEmailChange = useCallback(async () => {
    setActionLoading(true);
    try {
      await apiService.cancelEmailChange();
      setProfile((prev) => ({
        ...prev,
        pending_email: null,
        pending_email_expires_at: null,
      }));
    } finally {
      setActionLoading(false);
    }
  }, []);

  const deleteAccount = useCallback(
    async (currentPassword: string, confirmation: string) => {
      setActionLoading(true);
      try {
        await apiService.deleteAccount({ currentPassword, confirmation });
        setUser(null);
        clearUserData();
        pushToast({
          variant: 'info',
          title: 'Account deleted',
          description: 'Your account and all associated SafeZone records were permanently removed.',
        });
      } finally {
        setActionLoading(false);
      }
    },
    [clearUserData, pushToast]
  );

  const addContact = useCallback(
    async (input: ContactInputPayload) => {
      if (!user) throw new Error('You must be signed in to add contacts.');
      setActionLoading(true);
      try {
        const created = await apiService.createContact(input);
        setContacts((prev) => [...prev, created]);
        appendNotification(
          'Emergency contact added',
          `${created.name} (${created.relationship}) saved to your account.`
        );
        pushToast({
          variant: 'success',
          title: 'Contact saved',
          description: `${created.name} added to your emergency contacts.`,
        });
        return created;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to save emergency contact.';
        pushToast({ variant: 'error', title: 'Failed to add contact', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast, user]
  );

  const updateContact = useCallback(
    async (id: string, input: ContactInputPayload) => {
      if (!user) throw new Error('You must be signed in to update contacts.');
      setActionLoading(true);
      try {
        const updated = await apiService.updateContact(id, input);
        setContacts((prev) => prev.map((c) => (c.id === id ? updated : c)));
        appendNotification(
          'Emergency contact updated',
          `Updated details for ${updated.name}.`
        );
        pushToast({
          variant: 'success',
          title: 'Contact updated',
          description: `${updated.name} has been updated.`,
        });
        return updated;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to update emergency contact.';
        pushToast({ variant: 'error', title: 'Update failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast, user]
  );

  const reorderContacts = useCallback(
    async (orderedIds: string[]) => {
      if (!user) return;
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      setContacts((prev) =>
        [...prev]
          .map((c) => ({ ...c, sort_order: orderMap.get(c.id) ?? c.sort_order }))
          .sort((a, b) => a.sort_order - b.sort_order)
      );
      try {
        await apiService.reorderContacts(orderedIds);
      } catch (err) {
        await loadUserWorkspace();
        const msg =
          err instanceof Error ? err.message : 'Unable to save recipient order.';
        pushToast({ variant: 'error', title: 'Reorder failed', description: msg });
      }
    },
    [loadUserWorkspace, pushToast, user]
  );

  const deleteContact = useCallback(
    async (id: string) => {
      if (!user) throw new Error('You must be signed in to delete contacts.');
      const target = contacts.find((c) => c.id === id);
      setActionLoading(true);
      try {
        await apiService.deleteContact(id);
        setContacts((prev) => prev.filter((c) => c.id !== id));
        setPreferences((prev) => ({
          ...prev,
          default_contact_ids: prev.default_contact_ids.filter(
            (cid) => cid !== id
          ),
        }));
        if (target) {
          appendNotification(
            'Emergency contact removed',
            `${target.name} was removed from your emergency contacts.`
          );
          pushToast({
            variant: 'info',
            title: 'Contact deleted',
            description: `${target.name} has been removed.`,
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to delete emergency contact.';
        pushToast({ variant: 'error', title: 'Delete failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, contacts, pushToast, user]
  );

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!user) throw new Error('You must be signed in to update your profile.');
      setActionLoading(true);
      try {
        const savedName = await apiService.updateDisplayName(displayName);
        setProfile((prev) => ({ ...prev, display_name: savedName }));
        appendNotification(
          'Profile updated',
          `Display name updated to ${savedName}.`
        );
        pushToast({
          variant: 'success',
          title: 'Profile updated',
          description: 'Your display name has been saved.',
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to update profile.';
        pushToast({ variant: 'error', title: 'Profile update failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast, user]
  );

  const updateProfileAndPreferences = useCallback(
    async (nextProfile: StudentProfile, nextPreferences: SafetyPreferences) => {
      if (!user) throw new Error('You must be signed in to save safety settings.');
      setActionLoading(true);
      try {
        await apiService.saveSafetySettings(nextProfile, nextPreferences);
        setProfile(nextProfile);
        setPreferences(nextPreferences);

        appendNotification(
          'Safety settings saved',
          'Your profile and emergency preferences were saved.'
        );
        pushToast({
          variant: 'success',
          title: 'Settings saved',
          description: 'Your profile and safety preferences have been saved.',
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to save safety settings.';
        pushToast({ variant: 'error', title: 'Save failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [appendNotification, pushToast, user]
  );

  const saveSosDraft = useCallback(
    async (input: { message: string; location_text: string }) => {
      if (!user) throw new Error('You must be signed in to save an SOS draft.');
      setActionLoading(true);
      try {
        const created = await apiService.createSosDraft(input);
        setDrafts((prev) => [created, ...prev]);
        if (preferences.draft_confirmation_alerts) {
          appendNotification(
            'SOS message draft saved',
            'Your emergency message draft was saved to your account.'
          );
        }
        pushToast({
          variant: 'success',
          title: 'SOS draft saved',
          description:
            'Your message draft is saved and ready to copy or share manually.',
        });
        return created;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to save SOS draft.';
        pushToast({ variant: 'error', title: 'Draft save failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [
      appendNotification,
      preferences.draft_confirmation_alerts,
      pushToast,
      user,
    ]
  );

  const deleteSosDraft = useCallback(
    async (id: string) => {
      if (!user) throw new Error('You must be signed in to delete an SOS draft.');
      setActionLoading(true);
      try {
        await apiService.deleteSosDraft(id);
        setDrafts((prev) => prev.filter((d) => d.id !== id));
        pushToast({
          variant: 'info',
          title: 'SOS draft deleted',
          description: 'The saved draft has been removed from your history.',
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to delete SOS draft.';
        pushToast({ variant: 'error', title: 'Delete failed', description: msg });
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [pushToast, user]
  );

  const upsertAlertInState = useCallback((record: SosAlertRecord) => {
    setAlerts((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      if (exists) {
        return prev.map((a) => (a.id === record.id ? record : a));
      }
      return [record, ...prev];
    });
  }, []);

  const createSosAlert = useCallback(
    async (input: {
      idempotency_key: string;
      mode: SosAlertMode;
      message: string;
      recipient_ids: string[];
      location_included: boolean;
      location_summary: string;
    }) => {
      const record = await apiService.createSosAlert(input);
      upsertAlertInState(record);
      return record;
    },
    [upsertAlertInState]
  );

  const cancelSosAlert = useCallback(
    async (alertId: string) => {
      const record = await apiService.cancelSosAlert(alertId);
      upsertAlertInState(record);
      appendNotification('SOS send cancelled', 'Alert cancelled before dispatch.');
      pushToast({
        variant: 'info',
        title: 'SOS cancelled',
        description: 'No messages were dispatched.',
      });
      return record;
    },
    [appendNotification, pushToast, upsertAlertInState]
  );

  const dispatchSosAlert = useCallback(
    async (alertId: string) => {
      const record = await apiService.dispatchSosAlert(alertId);
      upsertAlertInState(record);
      const label =
        record.mode === 'test'
          ? 'Test simulation completed'
          : record.status === 'completed'
          ? 'SOS alert dispatched'
          : 'SOS dispatch completed with notices';
      appendNotification(label, `Status: ${record.status}`);
      return record;
    },
    [appendNotification, upsertAlertInState]
  );

  const retrySosAlert = useCallback(
    async (alertId: string) => {
      setActionLoading(true);
      try {
        const record = await apiService.retrySosAlert(alertId);
        upsertAlertInState(record);
        return record;
      } finally {
        setActionLoading(false);
      }
    },
    [upsertAlertInState]
  );

  const deleteSosAlert = useCallback(
    async (alertId: string) => {
      setActionLoading(true);
      try {
        await apiService.deleteSosAlert(alertId);
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
        pushToast({
          variant: 'info',
          title: 'Alert record deleted',
          description: 'The SOS alert record was removed from your account.',
        });
      } finally {
        setActionLoading(false);
      }
    },
    [pushToast]
  );

  const clearStoredLocations = useCallback(async () => {
    setActionLoading(true);
    try {
      await apiService.clearStoredLocations();
      setAlerts((prev) =>
        prev.map((a) => ({
          ...a,
          location_included: false,
          location_summary: '',
        }))
      );
      setDrafts((prev) => prev.map((d) => ({ ...d, location_text: '' })));
      appendNotification(
        'Location history cleared',
        'Stored location details were removed from your saved drafts and alert history.'
      );
      pushToast({
        variant: 'success',
        title: 'Stored locations cleared',
        description: 'Location snapshots have been removed from past records.',
      });
    } finally {
      setActionLoading(false);
    }
  }, [appendNotification, pushToast]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  return (
    <SafeZoneContext.Provider
      value={{
        user,
        authLoading,
        dataLoading,
        actionLoading,
        dataError,
        isOffline,
        contacts,
        profile,
        preferences,
        drafts,
        alerts,
        capabilities,
        newRecoveryKey,
        dismissNewRecoveryKey: () => setNewRecoveryKey(null),
        notifications,
        toasts,
        signIn,
        signUp,
        signOut,
        refreshSession,
        changePassword,
        regenerateRecoveryKey,
        requestEmailChange,
        verifyEmailChange,
        cancelEmailChange,
        deleteAccount,
        refreshData,
        addContact,
        updateContact,
        reorderContacts,
        deleteContact,
        updateDisplayName,
        updateProfileAndPreferences,
        saveSosDraft,
        deleteSosDraft,
        createSosAlert,
        cancelSosAlert,
        dispatchSosAlert,
        retrySosAlert,
        deleteSosAlert,
        clearStoredLocations,
        markAllNotificationsRead,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </SafeZoneContext.Provider>
  );
}

export function useSafeZone(): SafeZoneContextValue {
  const ctx = useContext(SafeZoneContext);
  if (!ctx) {
    throw new Error('useSafeZone must be used inside SafeZoneProvider');
  }
  return ctx;
}
