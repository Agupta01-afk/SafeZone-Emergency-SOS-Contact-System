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
  SafetyPreferences,
  SosDraft,
  StudentProfile,
  ToastMessage,
  TrustedContact,
} from '../types/safezone';

interface SafeZoneContextValue {
  user: AppUser | null;
  authLoading: boolean;
  dataLoading: boolean;
  actionLoading: boolean;
  dataError: string | null;
  contacts: TrustedContact[];
  profile: StudentProfile;
  preferences: SafetyPreferences;
  drafts: SosDraft[];
  notifications: ActivityNotification[];
  toasts: ToastMessage[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshData: () => Promise<void>;
  addContact: (input: {
    name: string;
    phone: string;
    priority: ContactPriority;
  }) => Promise<TrustedContact>;
  updateContact: (
    id: string,
    input: {
      name: string;
      phone: string;
      priority: ContactPriority;
    }
  ) => Promise<TrustedContact>;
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
};

const SafeZoneContext = createContext<SafeZoneContextValue | null>(null);

export function SafeZoneProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [profile, setProfile] = useState<StudentProfile>(EMPTY_PROFILE);
  const [preferences, setPreferences] =
    useState<SafetyPreferences>(DEFAULT_PREFERENCES);
  const [drafts, setDrafts] = useState<SosDraft[]>([]);
  const [notifications, setNotifications] = useState<ActivityNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts([{ ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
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
    setNotifications((prev) => [entry, ...prev].slice(0, 10));
  }, []);

  const clearUserData = useCallback(() => {
    setContacts([]);
    setProfile(EMPTY_PROFILE);
    setPreferences(DEFAULT_PREFERENCES);
    setDrafts([]);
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
        const registeredUser = await apiService.signUp(params);
        setToasts([]);
        setUser(registeredUser);
        await loadUserWorkspace();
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
          description: 'Your account password has been changed.',
        });
      } finally {
        setActionLoading(false);
      }
    },
    [pushToast]
  );

  const addContact = useCallback(
    async (input: { name: string; phone: string; priority: ContactPriority }) => {
      if (!user) throw new Error('You must be signed in to add contacts.');
      setActionLoading(true);
      try {
        const created = await apiService.createContact(input);
        setContacts((prev) => [created, ...prev]);
        appendNotification(
          'Emergency contact added',
          `${created.name} (${created.priority} priority) saved to your account.`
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
    async (
      id: string,
      input: { name: string; phone: string; priority: ContactPriority }
    ) => {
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
            'Your message draft is saved and ready to copy or share with your emergency contacts.',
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
        contacts,
        profile,
        preferences,
        drafts,
        notifications,
        toasts,
        signIn,
        signUp,
        signOut,
        changePassword,
        refreshData,
        addContact,
        updateContact,
        deleteContact,
        updateDisplayName,
        updateProfileAndPreferences,
        saveSosDraft,
        deleteSosDraft,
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
