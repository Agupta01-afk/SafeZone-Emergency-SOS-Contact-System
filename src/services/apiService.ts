import type {
  ContactPriority,
  NotificationPreference,
  ProviderCapabilities,
  SafetyPreferences,
  SosAlertMode,
  SosAlertRecord,
  SosDraft,
  StudentProfile,
  TrustedContact,
} from '../types/safezone';

export interface AppUser {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at?: string | null;
}

export interface WorkspacePayload {
  profile: StudentProfile;
  preferences: SafetyPreferences;
  contacts: TrustedContact[];
  drafts: SosDraft[];
  alerts: SosAlertRecord[];
  capabilities: ProviderCapabilities;
}

export interface RecoveryStatusPayload {
  emailConfigured: boolean;
  emailProvider: 'resend' | 'smtp' | 'mock' | null;
  recoveryKeySupported: boolean;
  adminRecoveryAvailable: boolean;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  last_sign_in_at: string | null;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'SafeZone-SPA',
      ...(init?.headers ?? {}),
    },
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export const apiService = {
  async getSession(): Promise<AppUser | null> {
    const data = await requestJson<{ user: AppUser | null }>('/api/auth/session', {
      method: 'GET',
    });
    return data.user;
  },

  async refreshSession(): Promise<AppUser> {
    const data = await requestJson<{ user: AppUser }>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return data.user;
  },

  async signUp(params: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ user: AppUser; recoveryKey: string }> {
    return requestJson<{ user: AppUser; recoveryKey: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async signIn(params: { email: string; password: string }): Promise<AppUser> {
    const data = await requestJson<{ user: AppUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return data.user;
  },

  async signOut(): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async changePassword(params: {
    currentPassword: string;
    newPassword: string;
  }): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async regenerateRecoveryKey(currentPassword: string): Promise<{
    recoveryKey: string;
    updatedAt: string;
  }> {
    return requestJson<{ recoveryKey: string; updatedAt: string }>(
      '/api/auth/recovery-key/regenerate',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword }),
      }
    );
  },

  async getRecoveryStatus(): Promise<RecoveryStatusPayload> {
    return requestJson<RecoveryStatusPayload>('/api/auth/recovery-status', {
      method: 'GET',
    });
  },

  async requestPasswordReset(email: string): Promise<{
    sent: boolean;
    emailConfigured: boolean;
    message?: string;
  }> {
    return requestJson<{ sent: boolean; emailConfigured: boolean; message?: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    );
  },

  async recoverWithKey(params: {
    email: string;
    recoveryKey: string;
    newPassword: string;
  }): Promise<{ ok: boolean; nextRecoveryKey: string; message: string }> {
    return requestJson<{ ok: boolean; nextRecoveryKey: string; message: string }>(
      '/api/auth/recover-with-key',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
  },

  async validateResetToken(token: string): Promise<boolean> {
    const data = await requestJson<{ valid: boolean }>(
      `/api/auth/reset-token/validate?token=${encodeURIComponent(token)}`,
      { method: 'GET' }
    );
    return data.valid;
  },

  async resetPasswordWithToken(params: {
    token: string;
    newPassword: string;
  }): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  // Administrator Recovery
  async getAdminStatus(): Promise<{
    envConfigured: boolean;
    claimed: boolean;
    authenticated: boolean;
  }> {
    return requestJson('/api/admin/status', { method: 'GET' });
  },

  async setupAdmin(passcode: string): Promise<void> {
    await requestJson('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  async loginAdmin(passcode: string): Promise<void> {
    await requestJson('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  async logoutAdmin(): Promise<void> {
    await requestJson('/api/admin/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async listAdminUsers(): Promise<AdminUserSummary[]> {
    const data = await requestJson<{ users: AdminUserSummary[] }>('/api/admin/users', {
      method: 'GET',
    });
    return data.users;
  },

  async createAdminRecoveryLink(params: {
    userId?: string;
    email?: string;
  }): Promise<{
    email: string;
    resetPath: string;
    resetUrl: string;
    expiresAt: number;
  }> {
    return requestJson('/api/admin/recovery-link', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  // Workspace & Profile
  async fetchWorkspace(): Promise<WorkspacePayload> {
    return requestJson<WorkspacePayload>('/api/workspace', {
      method: 'GET',
    });
  },

  async updateDisplayName(displayName: string): Promise<string> {
    const data = await requestJson<{ display_name: string }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({ display_name: displayName }),
    });
    return data.display_name;
  },

  async requestEmailChange(params: {
    newEmail: string;
    currentPassword: string;
  }): Promise<{ pending_email: string; expires_at: number }> {
    return requestJson('/api/profile/email-change', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async verifyEmailChange(code: string): Promise<{ email: string }> {
    return requestJson('/api/profile/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  async cancelEmailChange(): Promise<void> {
    await requestJson('/api/profile/email-change', {
      method: 'DELETE',
    });
  },

  async exportAccountJson(): Promise<string> {
    const response = await fetch('/api/account/export', {
      method: 'GET',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'SafeZone-SPA',
      },
    });
    if (!response.ok) {
      throw new Error(`Export failed with status ${response.status}`);
    }
    return response.text();
  },

  async deleteAccount(params: {
    currentPassword: string;
    confirmation: string;
  }): Promise<void> {
    await requestJson('/api/account', {
      method: 'DELETE',
      body: JSON.stringify(params),
    });
  },

  // Contacts
  async createContact(input: {
    name: string;
    relationship: string;
    country_code: string;
    phone: string;
    email: string;
    notification_preference: NotificationPreference;
    priority: ContactPriority;
  }): Promise<TrustedContact> {
    return requestJson<TrustedContact>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateContact(
    contactId: string,
    input: {
      name: string;
      relationship: string;
      country_code: string;
      phone: string;
      email: string;
      notification_preference: NotificationPreference;
      priority: ContactPriority;
    }
  ): Promise<TrustedContact> {
    return requestJson<TrustedContact>(`/api/contacts/${encodeURIComponent(contactId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async reorderContacts(orderedIds: string[]): Promise<string[]> {
    const data = await requestJson<{ orderedIds: string[] }>('/api/contacts/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    });
    return data.orderedIds;
  },

  async deleteContact(contactId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/contacts/${encodeURIComponent(contactId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  // SOS Alerts, Cancel Window, Dispatch, Retries & Privacy
  async createSosAlert(input: {
    idempotency_key: string;
    mode: SosAlertMode;
    message: string;
    recipient_ids: string[];
    location_included: boolean;
    location_summary: string;
  }): Promise<SosAlertRecord> {
    return requestJson<SosAlertRecord>('/api/sos/alerts', {
      method: 'POST',
      headers: {
        'Idempotency-Key': input.idempotency_key,
      },
      body: JSON.stringify(input),
    });
  },

  async cancelSosAlert(alertId: string): Promise<SosAlertRecord> {
    return requestJson<SosAlertRecord>(
      `/api/sos/alerts/${encodeURIComponent(alertId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  },

  async dispatchSosAlert(alertId: string): Promise<SosAlertRecord> {
    return requestJson<SosAlertRecord>(
      `/api/sos/alerts/${encodeURIComponent(alertId)}/dispatch`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  },

  async retrySosAlert(alertId: string): Promise<SosAlertRecord> {
    return requestJson<SosAlertRecord>(
      `/api/sos/alerts/${encodeURIComponent(alertId)}/retry`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  },

  async deleteSosAlert(alertId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/sos/alerts/${encodeURIComponent(alertId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async clearStoredLocations(): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/sos/clear-locations', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // Drafts & Safety Settings
  async createSosDraft(input: {
    message: string;
    location_text: string;
  }): Promise<SosDraft> {
    return requestJson<SosDraft>('/api/sos-drafts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async deleteSosDraft(draftId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/sos-drafts/${encodeURIComponent(draftId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async saveSafetySettings(
    profile: StudentProfile,
    preferences: SafetyPreferences
  ): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/safety-settings', {
      method: 'PUT',
      body: JSON.stringify({
        display_name: profile.display_name,
        phone: profile.phone,
        campus_info: profile.campus_info,
        use_initials_avatar: profile.use_initials_avatar,
        ...preferences,
      }),
    });
  },
};
