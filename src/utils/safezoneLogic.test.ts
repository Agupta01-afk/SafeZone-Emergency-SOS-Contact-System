import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProfileCompletion,
  filterAndSortContacts,
  formatSmsHref,
  formatTelHref,
  formatWhatsAppHref,
  generateSosMessage,
  getInitials,
  normalizeSupabaseConfig,
  validateContactInput,
  validateLoginInput,
  validatePasswordResetInput,
  validateProfileInput,
  validateRegisterInput,
} from './safezoneLogic';
import type { StudentProfile, TrustedContact } from '../types/safezone';

const sampleContacts: TrustedContact[] = [
  {
    id: 'c1',
    user_id: 'u1',
    name: 'Sunita Verma',
    phone: '+91 98765 43210',
    priority: 'High',
  },
  {
    id: 'c2',
    user_id: 'u1',
    name: 'Arvind Mehta',
    phone: '+91 98111 22334',
    priority: 'Low',
  },
  {
    id: 'c3',
    user_id: 'u1',
    name: 'Kabir Verma',
    phone: '+91 99887 76655',
    priority: 'Medium',
  },
];

const sampleProfile: StudentProfile = {
  user_id: 'u1',
  display_name: 'Ananya Verma',
  email: 'ananya.verma@campus.edu',
  phone: '+91 91234 56789',
  campus_info: 'North Campus Hostel B, Room 304',
  use_initials_avatar: false,
};

test('validateContactInput rejects empty name and invalid phone', () => {
  const res = validateContactInput(
    { name: '   ', phone: '123', priority: 'High' },
    sampleContacts
  );
  assert.equal(res.valid, false);
  assert.ok(res.errors.name);
  assert.ok(res.errors.phone);
});

test('validateContactInput prevents duplicate phone numbers ignoring formatting', () => {
  const res = validateContactInput(
    { name: 'Mom Backup', phone: '919876543210', priority: 'High' },
    sampleContacts
  );
  assert.equal(res.valid, false);
  assert.ok(res.errors.duplicate);
});

test('validateContactInput allows updating existing contact with its own name/phone', () => {
  const res = validateContactInput(
    { name: 'Sunita Verma', phone: '+91 98765 43210', priority: 'Medium' },
    sampleContacts,
    'c1'
  );
  assert.equal(res.valid, true);
});

test('validateProfileInput checks required display_name, email format, and optional phone', () => {
  const invalid = validateProfileInput({
    display_name: 'A',
    email: 'not-an-email',
    phone: 'bad',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.display_name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);

  const validWithoutPhone = validateProfileInput({
    display_name: 'Ananya Verma',
    email: 'ananya@campus.edu',
    phone: '',
  });
  assert.equal(validWithoutPhone.valid, true);

  const valid = validateProfileInput(sampleProfile);
  assert.equal(valid.valid, true);
});

test('validateLoginInput and validateRegisterInput enforce auth fields', () => {
  const badLogin = validateLoginInput({ email: 'bad', password: '' });
  assert.equal(badLogin.valid, false);
  assert.ok(badLogin.errors.email);
  assert.ok(badLogin.errors.password);

  const badReg = validateRegisterInput({
    name: 'A',
    email: 'student@campus.edu',
    password: '123',
    confirmPassword: '456',
  });
  assert.equal(badReg.valid, false);
  assert.ok(badReg.errors.name);
  assert.ok(badReg.errors.password);
  assert.ok(badReg.errors.confirmPassword);

  const goodReg = validateRegisterInput({
    name: 'Rohan Sharma',
    email: 'rohan@campus.edu',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(goodReg.valid, true);

  const badReset = validatePasswordResetInput({
    password: 'abc',
    confirmPassword: 'xyz',
  });
  assert.equal(badReset.valid, false);
});

test('filterAndSortContacts orders High -> Medium -> Low and filters by query', () => {
  const sorted = filterAndSortContacts(sampleContacts, '');
  assert.deepEqual(
    sorted.map((c) => c.priority),
    ['High', 'Medium', 'Low']
  );

  const filtered = filterAndSortContacts(sampleContacts, '98111');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'c2');
});

test('generateSosMessage injects student name, situation, and location cleanly', () => {
  const msg = generateSosMessage({
    studentName: 'Ananya Verma',
    location: 'Main Library Gate',
    situation: 'Feeling unsafe walking back to hostel.',
  });
  assert.match(msg, /Feeling unsafe walking back to hostel\./);
  assert.match(msg, /My name is Ananya Verma\./);
  assert.match(msg, /My current location is Main Library Gate\./);
  assert.match(msg, /Please contact me as soon as possible\./);
});

test('calculateProfileCompletion returns 100% when profile and High contact exist', () => {
  const result = calculateProfileCompletion(sampleProfile, sampleContacts);
  assert.equal(result.percentage, 100);
  assert.equal(result.label, 'Complete');
});

test('getInitials, formatTelHref, formatSmsHref, and formatWhatsAppHref format strings cleanly', () => {
  assert.equal(getInitials('Ananya Verma'), 'AV');
  assert.equal(formatTelHref('+91 98765-43210'), 'tel:+919876543210');
  assert.equal(
    formatSmsHref('+91 98765-43210', 'Need help now'),
    'sms:+919876543210?body=Need%20help%20now'
  );
  assert.equal(
    formatWhatsAppHref('Need help now', '+91 98765-43210'),
    'https://wa.me/919876543210?text=Need%20help%20now'
  );
  assert.equal(
    formatWhatsAppHref('Need help now'),
    'https://wa.me/?text=Need%20help%20now'
  );
});

test('normalizeSupabaseConfig strips /rest/v1, /auth/v1, trailing slashes, and quotes', () => {
  const withRestPath = normalizeSupabaseConfig(
    ' "https://abc123.supabase.co/rest/v1/" ',
    " 'sb_publishable_test' "
  );
  assert.equal(withRestPath.configured, true);
  assert.equal(withRestPath.url, 'https://abc123.supabase.co');
  assert.equal(withRestPath.key, 'sb_publishable_test');
  assert.equal(withRestPath.error, null);

  const withoutProtocol = normalizeSupabaseConfig(
    'abc123.supabase.co/auth/v1',
    'eyJhbGciOiJIUzI1NiJ9.test'
  );
  assert.equal(withoutProtocol.configured, true);
  assert.equal(withoutProtocol.url, 'https://abc123.supabase.co');

  const dashboardUrl = normalizeSupabaseConfig(
    'https://supabase.com/dashboard/project/abc123xyz/settings/api',
    'eyJtest'
  );
  assert.equal(dashboardUrl.configured, false);
  assert.match(dashboardUrl.error ?? '', /https:\/\/abc123xyz\.supabase\.co/);
});

