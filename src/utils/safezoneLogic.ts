import type {
  ContactPriority,
  StudentProfile,
  TrustedContact,
} from '../types/safezone';

export interface ContactValidationResult {
  valid: boolean;
  errors: {
    name?: string;
    phone?: string;
    duplicate?: string;
  };
}

export interface ProfileValidationResult {
  valid: boolean;
  errors: {
    display_name?: string;
    email?: string;
    phone?: string;
  };
}

export interface AuthValidationResult {
  valid: boolean;
  errors: {
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  };
}

const PRIORITY_RANK: Record<ContactPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isValidPhoneNumber(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return false;
  if (!/^[+\d\s().-]+$/.test(trimmed)) return false;
  const digits = normalizePhoneDigits(trimmed);
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateLoginInput(input: {
  email: string;
  password: string;
}): AuthValidationResult {
  const errors: AuthValidationResult['errors'] = {};
  if (!input.email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!input.password) {
    errors.password = 'Password is required.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateRegisterInput(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): AuthValidationResult {
  const errors: AuthValidationResult['errors'] = {};

  if (!input.name.trim()) {
    errors.name = 'Full name is required.';
  } else if (input.name.trim().length < 2) {
    errors.name = 'Full name must be at least 2 characters.';
  }

  if (!input.email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!input.password) {
    errors.password = 'Password is required.';
  } else if (input.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validatePasswordResetInput(input: {
  password: string;
  confirmPassword: string;
}): AuthValidationResult {
  const errors: AuthValidationResult['errors'] = {};

  if (!input.password) {
    errors.password = 'New password is required.';
  } else if (input.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateContactInput(
  input: { name: string; phone: string; priority: ContactPriority },
  existingContacts: TrustedContact[],
  editingId?: string
): ContactValidationResult {
  const errors: ContactValidationResult['errors'] = {};
  const trimmedName = input.name.trim();
  const trimmedPhone = input.phone.trim();

  if (!trimmedName) {
    errors.name = 'Full name is required.';
  } else if (trimmedName.length < 2) {
    errors.name = 'Name must be at least 2 characters long.';
  }

  if (!trimmedPhone) {
    errors.phone = 'Phone number is required.';
  } else if (!isValidPhoneNumber(trimmedPhone)) {
    errors.phone = 'Enter a valid phone number (7 to 15 digits).';
  }

  if (!errors.name && !errors.phone) {
    const incomingDigits = normalizePhoneDigits(trimmedPhone);
    const normalizedName = trimmedName.toLowerCase();

    const duplicate = existingContacts.find((contact) => {
      if (editingId && contact.id === editingId) return false;
      const samePhone = normalizePhoneDigits(contact.phone) === incomingDigits;
      const sameName = contact.name.trim().toLowerCase() === normalizedName;
      return samePhone || sameName;
    });

    if (duplicate) {
      if (normalizePhoneDigits(duplicate.phone) === incomingDigits) {
        errors.duplicate = `An emergency contact with phone number ${duplicate.phone} (${duplicate.name}) already exists.`;
      } else {
        errors.duplicate = `An emergency contact named "${duplicate.name}" already exists.`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateProfileInput(
  input: Pick<StudentProfile, 'display_name' | 'email' | 'phone'>,
  options?: { requirePhone?: boolean }
): ProfileValidationResult {
  const errors: ProfileValidationResult['errors'] = {};

  if (!input.display_name.trim()) {
    errors.display_name = 'Student full name is required.';
  } else if (input.display_name.trim().length < 2) {
    errors.display_name = 'Name must be at least 2 characters.';
  }

  const trimmedEmail = input.email.trim();
  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (input.phone.trim()) {
    if (!isValidPhoneNumber(input.phone)) {
      errors.phone = 'Enter a valid phone number (7 to 15 digits).';
    }
  } else if (options?.requirePhone) {
    errors.phone = 'Phone number is required.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function filterAndSortContacts(
  contacts: TrustedContact[],
  query: string,
  priorityFilter: ContactPriority | 'All' = 'All'
): TrustedContact[] {
  const q = query.trim().toLowerCase();
  const qDigits = normalizePhoneDigits(q);

  return contacts
    .filter((contact) => {
      if (priorityFilter !== 'All' && contact.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      const matchesName = contact.name.toLowerCase().includes(q);
      const matchesPhone =
        contact.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && normalizePhoneDigits(contact.phone).includes(qDigits));
      const matchesPriority = contact.priority.toLowerCase().includes(q);
      return matchesName || matchesPhone || matchesPriority;
    })
    .sort((a, b) => {
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    });
}

export function generateSosMessage(params: {
  studentName: string;
  location: string;
  situation?: string;
  includeTimestamp?: boolean;
  formattedTime?: string;
  tone?: 'standard' | 'concise';
}): string {
  const name = params.studentName.trim() || '[Student Name]';
  const location = params.location.trim() || '[Location]';
  const situation =
    params.situation?.trim() || 'I may be facing an emergency situation.';

  if (params.tone === 'concise') {
    const timeLine =
      params.includeTimestamp && params.formattedTime
        ? `\nTime: ${params.formattedTime}`
        : '';
    return `Urgent: ${situation} My name is ${name}. Current location: ${location}.${timeLine}\nPlease call or reach out immediately.`;
  }

  const timeSection =
    params.includeTimestamp && params.formattedTime
      ? `\nTimestamp: ${params.formattedTime}`
      : '';

  return `Hello, I need assistance. ${situation}

My name is ${name}.
My current location is ${location}.${timeSection}

Please contact me as soon as possible.`;
}

export function calculateProfileCompletion(
  profile: StudentProfile,
  contacts: TrustedContact[]
): {
  percentage: number;
  completedFields: number;
  totalFields: number;
  label: string;
} {
  const checks = [
    Boolean(profile.display_name.trim()),
    Boolean(profile.email.trim()),
    Boolean(profile.phone.trim()),
    Boolean(profile.campus_info.trim()),
    contacts.length >= 1,
    contacts.some((c) => c.priority === 'High'),
  ];
  const completedFields = checks.filter(Boolean).length;
  const totalFields = checks.length;
  const percentage = Math.round((completedFields / totalFields) * 100);

  let label = 'Needs Attention';
  if (percentage === 100) {
    label = 'Complete';
  } else if (percentage >= 65) {
    label = 'Almost Ready';
  }

  return { percentage, completedFields, totalFields, label };
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SZ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatTelHref(phone: string): string {
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

export function formatSmsHref(phone: string, message: string): string {
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  return `sms:${cleaned}?body=${encodeURIComponent(message)}`;
}

export function formatWhatsAppHref(message: string, phone?: string): string {
  const digits = phone ? normalizePhoneDigits(phone) : '';
  const encodedMessage = encodeURIComponent(message);
  return digits
    ? `https://wa.me/${digits}?text=${encodedMessage}`
    : `https://wa.me/?text=${encodedMessage}`;
}

export interface NormalizedSupabaseConfig {
  configured: boolean;
  url: string;
  key: string;
  error: string | null;
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeSupabaseConfig(
  rawUrl?: string,
  rawKey?: string
): NormalizedSupabaseConfig {
  const cleanUrlInput = stripOuterQuotes(rawUrl ?? '');
  const cleanKey = stripOuterQuotes(rawKey ?? '');

  if (!cleanUrlInput || !cleanKey) {
    return {
      configured: false,
      url: cleanUrlInput,
      key: cleanKey,
      error: null,
    };
  }

  const withProtocol = /^https?:\/\//i.test(cleanUrlInput)
    ? cleanUrlInput
    : `https://${cleanUrlInput}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return {
      configured: false,
      url: '',
      key: cleanKey,
      error:
        'VITE_SUPABASE_URL is not a valid URL. Use your base Project URL (for example: https://your-project-ref.supabase.co).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      configured: false,
      url: '',
      key: cleanKey,
      error: 'VITE_SUPABASE_URL must start with https://.',
    };
  }

  // Catch accidental copy-paste of the Supabase web dashboard URL
  if (
    (parsed.hostname === 'supabase.com' || parsed.hostname === 'app.supabase.com') &&
    parsed.pathname.includes('/dashboard/project/')
  ) {
    const match = parsed.pathname.match(/\/dashboard\/project\/([a-z0-9-]+)/i);
    const suggested = match
      ? `https://${match[1]}.supabase.co`
      : 'https://<project-ref>.supabase.co';
    return {
      configured: false,
      url: '',
      key: cleanKey,
      error: `VITE_SUPABASE_URL is set to your Supabase Dashboard URL. Replace it with your Project API URL: ${suggested}`,
    };
  }

  // For Supabase Cloud domains, always strip any extra path (such as /rest/v1, /auth/v1, or trailing /)
  // because @supabase/supabase-js appends /auth/v1 and /rest/v1 automatically.
  const isSupabaseHost =
    parsed.hostname.endsWith('.supabase.co') ||
    parsed.hostname.endsWith('.supabase.in') ||
    parsed.hostname.endsWith('.supabase.net');

  let normalizedUrl: string;
  if (isSupabaseHost) {
    normalizedUrl = parsed.origin;
  } else {
    const strippedPath = parsed.pathname
      .replace(/\/(rest|auth|storage|functions|realtime|graphql)\/v1.*$/i, '')
      .replace(/\/+$/, '');
    normalizedUrl = `${parsed.origin}${strippedPath}`;
  }

  return {
    configured: true,
    url: normalizedUrl,
    key: cleanKey,
    error: null,
  };
}

