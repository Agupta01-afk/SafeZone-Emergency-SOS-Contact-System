import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import type {
  ContactPriority,
  NotificationPreference,
  StudentProfile,
  TrustedContact,
} from '../types/safezone';

export interface ContactValidationResult {
  valid: boolean;
  normalizedPhone: string;
  errors: {
    name?: string;
    relationship?: string;
    phone?: string;
    email?: string;
    notification_preference?: string;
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

export interface CountryOption {
  code: CountryCode;
  label: string;
  dialCode: string;
  example: string;
}

export const SUPPORTED_COUNTRIES: CountryOption[] = [
  { code: 'IN', label: 'India (+91)', dialCode: '+91', example: '+91 98765 43210' },
  { code: 'US', label: 'United States (+1)', dialCode: '+1', example: '+1 415 555 0100' },
  { code: 'CA', label: 'Canada (+1)', dialCode: '+1', example: '+1 416 555 0100' },
  { code: 'GB', label: 'United Kingdom (+44)', dialCode: '+44', example: '+44 7700 900077' },
  { code: 'AU', label: 'Australia (+61)', dialCode: '+61', example: '+61 412 345 678' },
  { code: 'SG', label: 'Singapore (+65)', dialCode: '+65', example: '+65 8123 4567' },
  { code: 'AE', label: 'UAE (+971)', dialCode: '+971', example: '+971 50 123 4567' },
  { code: 'DE', label: 'Germany (+49)', dialCode: '+49', example: '+49 151 23456789' },
  { code: 'FR', label: 'France (+33)', dialCode: '+33', example: '+33 6 12 34 56 78' },
  { code: 'JP', label: 'Japan (+81)', dialCode: '+81', example: '+81 90 1234 5678' },
];

export const SUPPORTED_RELATIONSHIPS: string[] = [
  'Mother',
  'Father',
  'Guardian',
  'Sibling',
  'Spouse / Partner',
  'Roommate',
  'Friend',
  'Campus Security',
  'Faculty Advisor',
  'Other',
];

const PRIORITY_RANK: Record<ContactPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isSupportedCountryCode(code: string): code is CountryCode {
  return SUPPORTED_COUNTRIES.some((c) => c.code === code.toUpperCase());
}

export function normalizePhoneForCountry(
  rawPhone: string,
  countryCode: string = 'IN'
): { valid: boolean; e164: string; international: string; error?: string } {
  const trimmed = rawPhone.trim();
  const normalizedCountry = (
    isSupportedCountryCode(countryCode) ? countryCode.toUpperCase() : 'IN'
  ) as CountryCode;

  if (!trimmed) {
    return {
      valid: false,
      e164: '',
      international: '',
      error: 'Phone number is required.',
    };
  }

  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return {
      valid: false,
      e164: '',
      international: '',
      error: 'Phone number may contain only digits, spaces, +, (), ., or hyphens.',
    };
  }

  const parsed = parsePhoneNumberFromString(trimmed, normalizedCountry);
  if (!parsed || !parsed.isValid()) {
    const country = SUPPORTED_COUNTRIES.find((c) => c.code === normalizedCountry);
    return {
      valid: false,
      e164: '',
      international: '',
      error: country
        ? `Enter a valid ${country.label.split(' (')[0]} phone number (e.g., ${country.example}).`
        : 'Enter a valid phone number for the selected country.',
    };
  }

  return {
    valid: true,
    e164: parsed.number,
    international: parsed.formatInternational(),
  };
}

export function isValidPhoneNumber(phone: string, countryCode: string = 'IN'): boolean {
  return normalizePhoneForCountry(phone, countryCode).valid;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function validatePasswordPolicy(password: string): string | undefined {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return undefined;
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
  } else if (input.name.trim().length > 100) {
    errors.name = 'Full name must be 100 characters or fewer.';
  }

  if (!input.email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }

  const passwordErr = validatePasswordPolicy(input.password);
  if (passwordErr) {
    errors.password = passwordErr;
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

  const passwordErr = validatePasswordPolicy(input.password);
  if (passwordErr) {
    errors.password = passwordErr;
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
  input: {
    name: string;
    relationship?: string;
    country_code?: string;
    phone: string;
    email?: string;
    notification_preference?: NotificationPreference;
    priority: ContactPriority;
  },
  existingContacts: TrustedContact[],
  editingId?: string
): ContactValidationResult {
  const errors: ContactValidationResult['errors'] = {};
  const trimmedName = input.name.trim();
  const trimmedRelationship = (input.relationship ?? 'Emergency Contact').trim();
  const countryCode = input.country_code || 'IN';
  const trimmedEmail = (input.email ?? '').trim().toLowerCase();
  const pref = input.notification_preference ?? 'sms';

  if (!trimmedName) {
    errors.name = 'Full name is required.';
  } else if (trimmedName.length < 2 || trimmedName.length > 100) {
    errors.name = 'Name must be between 2 and 100 characters.';
  }

  if (!trimmedRelationship || trimmedRelationship.length < 2 || trimmedRelationship.length > 60) {
    errors.relationship = 'Relationship must be between 2 and 60 characters.';
  }

  const phoneResult = normalizePhoneForCountry(input.phone, countryCode);
  if (!phoneResult.valid) {
    errors.phone = phoneResult.error;
  }

  if (trimmedEmail && !isValidEmail(trimmedEmail)) {
    errors.email = 'Enter a valid email address or leave blank.';
  }

  if ((pref === 'email' || pref === 'both') && !trimmedEmail) {
    errors.email = 'An email address is required when Email alerts are selected.';
  }

  if (!errors.name && !errors.phone && !errors.email) {
    const normalizedName = trimmedName.toLowerCase();

    const duplicate = existingContacts.find((contact) => {
      if (editingId && contact.id === editingId) return false;
      const samePhone = contact.phone === phoneResult.e164 || normalizePhoneDigits(contact.phone) === normalizePhoneDigits(phoneResult.e164);
      const sameName = contact.name.trim().toLowerCase() === normalizedName;
      const sameEmail =
        Boolean(trimmedEmail) &&
        Boolean(contact.email) &&
        contact.email.trim().toLowerCase() === trimmedEmail;
      return samePhone || sameName || sameEmail;
    });

    if (duplicate) {
      if (
        duplicate.phone === phoneResult.e164 ||
        normalizePhoneDigits(duplicate.phone) === normalizePhoneDigits(phoneResult.e164)
      ) {
        errors.duplicate = `An emergency contact with phone number ${duplicate.phone} (${duplicate.name}) already exists.`;
      } else if (
        trimmedEmail &&
        duplicate.email &&
        duplicate.email.trim().toLowerCase() === trimmedEmail
      ) {
        errors.duplicate = `An emergency contact with email ${duplicate.email} (${duplicate.name}) already exists.`;
      } else {
        errors.duplicate = `An emergency contact named "${duplicate.name}" already exists.`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedPhone: phoneResult.e164,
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
  } else if (input.display_name.trim().length > 100) {
    errors.display_name = 'Name must be 100 characters or fewer.';
  }

  const trimmedEmail = input.email.trim();
  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (input.phone.trim()) {
    if (!isValidPhoneNumber(input.phone, 'IN')) {
      errors.phone = 'Enter a valid phone number with country code (e.g., +91 98765 43210).';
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
  priorityFilter: ContactPriority | 'All' = 'All',
  orderBy: 'priority' | 'custom' = 'priority'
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
      const matchesRelationship = (contact.relationship ?? '').toLowerCase().includes(q);
      const matchesEmail = (contact.email ?? '').toLowerCase().includes(q);
      const matchesPhone =
        contact.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && normalizePhoneDigits(contact.phone).includes(qDigits));
      const matchesPriority = contact.priority.toLowerCase().includes(q);
      return (
        matchesName ||
        matchesRelationship ||
        matchesEmail ||
        matchesPhone ||
        matchesPriority
      );
    })
    .sort((a, b) => {
      if (orderBy === 'custom') {
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
      }
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });
}

export function generateSosMessage(params: {
  studentName: string;
  location: string;
  includeLocation?: boolean;
  situation?: string;
  includeTimestamp?: boolean;
  formattedTime?: string;
  tone?: 'standard' | 'concise';
}): string {
  const name = params.studentName.trim() || '[Student Name]';
  const includeLoc = params.includeLocation !== false && Boolean(params.location.trim());
  const locationText = includeLoc ? params.location.trim() : 'Not shared';
  const situation =
    params.situation?.trim() || 'I may be facing an emergency situation.';

  if (params.tone === 'concise') {
    const timeLine =
      params.includeTimestamp && params.formattedTime
        ? `\nTime: ${params.formattedTime}`
        : '';
    return `Urgent: ${situation} My name is ${name}. Location: ${locationText}.${timeLine}\nPlease call or reach out immediately.`;
  }

  const timeSection =
    params.includeTimestamp && params.formattedTime
      ? `\nTimestamp: ${params.formattedTime}`
      : '';

  return `Hello, I need assistance. ${situation}

My name is ${name}.
Location: ${locationText}.${timeSection}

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
