import type {
  ContactPriority,
  SafetyPreferences,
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

  async signUp(params: {
    name: string;
    email: string;
    password: string;
  }): Promise<AppUser> {
    const data = await requestJson<{ user: AppUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return data.user;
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

  async createContact(input: {
    name: string;
    phone: string;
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
      phone: string;
      priority: ContactPriority;
    }
  ): Promise<TrustedContact> {
    return requestJson<TrustedContact>(`/api/contacts/${encodeURIComponent(contactId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deleteContact(contactId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/contacts/${encodeURIComponent(contactId)}`,
      {
        method: 'DELETE',
      }
    );
  },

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
