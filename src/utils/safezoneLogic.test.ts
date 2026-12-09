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
  normalizePhoneForCountry,
  validateContactInput,
  validateLoginInput,
  validatePasswordPolicy,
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
    relationship: 'Mother',
    country_code: 'IN',
    phone: '+919876543210',
    email: 'sunita@example.com',
    notification_preference: 'both',
    priority: 'High',
    sort_order: 2,
  },
  {
    id: 'c2',
    user_id: 'u1',
    name: 'Arvind Mehta',
    relationship: 'Roommate',
    country_code: 'IN',
    phone: '+919811122334',
    email: '',
    notification_preference: 'sms',
    priority: 'Low',
    sort_order: 0,
  },
  {
    id: 'c3',
    user_id: 'u1',
    name: 'Kabir Verma',
    relationship: 'Sibling',
    country_code: 'US',
    phone: '+14155550100',
    email: 'kabir@example.com',
    notification_preference: 'email',
    priority: 'Medium',
    sort_order: 1,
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

test('normalizePhoneForCountry validates and normalizes E.164 phone numbers per country', () => {
  const inLocal = normalizePhoneForCountry('98765 43210', 'IN');
  assert.equal(inLocal.valid, true);
  assert.equal(inLocal.e164, '+919876543210');

  const usLocal = normalizePhoneForCountry('(415) 555-0100', 'US');
  assert.equal(usLocal.valid, true);
  assert.equal(usLocal.e164, '+14155550100');

  const invalidForCountry = normalizePhoneForCountry('12345', 'IN');
  assert.equal(invalidForCountry.valid, false);
  assert.ok(invalidForCountry.error);
});

test('validateContactInput validates relationship, email requirement, phone, and duplicates', () => {
  const res = validateContactInput(
    {
      name: '   ',
      relationship: 'A',
      country_code: 'IN',
      phone: '123',
      email: 'not-an-email',
      notification_preference: 'both',
      priority: 'High',
    },
    sampleContacts
  );
  assert.equal(res.valid, false);
  assert.ok(res.errors.name);
  assert.ok(res.errors.relationship);
  assert.ok(res.errors.phone);
  assert.ok(res.errors.email);

  const missingEmailForPref = validateContactInput(
    {
      name: 'Priya Sharma',
      relationship: 'Friend',
      country_code: 'IN',
      phone: '9822233445',
      email: '',
      notification_preference: 'email',
      priority: 'Medium',
    },
    sampleContacts
  );
  assert.equal(missingEmailForPref.valid, false);
  assert.ok(missingEmailForPref.errors.email);
});

test('validateContactInput prevents duplicate phone or email ignoring formatting', () => {
  const dupPhone = validateContactInput(
    {
      name: 'Mom Backup',
      relationship: 'Mother',
      country_code: 'IN',
      phone: '9876543210',
      email: '',
      notification_preference: 'sms',
      priority: 'High',
    },
    sampleContacts
  );
  assert.equal(dupPhone.valid, false);
  assert.ok(dupPhone.errors.duplicate);

  const dupEmail = validateContactInput(
    {
      name: 'Different Name',
      relationship: 'Friend',
      country_code: 'IN',
      phone: '9911223344',
      email: 'SUNITA@example.com',
      notification_preference: 'both',
      priority: 'Medium',
    },
    sampleContacts
  );
  assert.equal(dupEmail.valid, false);
  assert.ok(dupEmail.errors.duplicate);
});

test('validateContactInput allows updating existing contact with its own details', () => {
  const res = validateContactInput(
    {
      name: 'Sunita Verma',
      relationship: 'Mother',
      country_code: 'IN',
      phone: '+91 98765 43210',
      email: 'sunita@example.com',
      notification_preference: 'both',
      priority: 'Medium',
    },
    sampleContacts,
    'c1'
  );
  assert.equal(res.valid, true);
  assert.equal(res.normalizedPhone, '+919876543210');
});

test('validateProfileInput checks display_name, email, and country phone validation', () => {
  const invalid = validateProfileInput({
    display_name: 'A',
    email: 'not-an-email',
    phone: 'bad',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.display_name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);

  const valid = validateProfileInput(sampleProfile);
  assert.equal(valid.valid, true);
});

test('validatePasswordPolicy, validateLoginInput, and validateRegisterInput enforce auth rules', () => {
  assert.ok(validatePasswordPolicy('short'));
  assert.ok(validatePasswordPolicy('allletters'));
  assert.ok(validatePasswordPolicy('12345678'));
  assert.equal(validatePasswordPolicy('SafeZone9'), undefined);

  const badLogin = validateLoginInput({ email: 'bad', password: '' });
  assert.equal(badLogin.valid, false);

  const badReg = validateRegisterInput({
    name: 'A',
    email: 'student@campus.edu',
    password: 'weak',
    confirmPassword: 'other',
  });
  assert.equal(badReg.valid, false);
  assert.ok(badReg.errors.name);
  assert.ok(badReg.errors.password);
  assert.ok(badReg.errors.confirmPassword);

  const goodReg = validateRegisterInput({
    name: 'Rohan Sharma',
    email: 'rohan@campus.edu',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(goodReg.valid, true);

  const badReset = validatePasswordResetInput({
    password: 'abc',
    confirmPassword: 'xyz',
  });
  assert.equal(badReset.valid, false);
});

test('filterAndSortContacts supports priority ordering and custom sort_order', () => {
  const byPriority = filterAndSortContacts(sampleContacts, '', 'All', 'priority');
  assert.deepEqual(
    byPriority.map((c) => c.priority),
    ['High', 'Medium', 'Low']
  );

  const byCustomOrder = filterAndSortContacts(sampleContacts, '', 'All', 'custom');
  assert.deepEqual(
    byCustomOrder.map((c) => c.id),
    ['c2', 'c3', 'c1']
  );

  const filteredByRelationship = filterAndSortContacts(sampleContacts, 'Mother');
  assert.equal(filteredByRelationship.length, 1);
  assert.equal(filteredByRelationship[0].id, 'c1');
});

test('generateSosMessage includes location only when permitted and omits when declined', () => {
  const withLoc = generateSosMessage({
    studentName: 'Ananya Verma',
    location: 'Main Library Gate',
    includeLocation: true,
    situation: 'Feeling unsafe walking back to hostel.',
  });
  assert.match(withLoc, /Location: Main Library Gate\./);

  const withoutLoc = generateSosMessage({
    studentName: 'Ananya Verma',
    location: 'Main Library Gate',
    includeLocation: false,
    situation: 'Need urgent help.',
  });
  assert.match(withoutLoc, /Location: Not shared\./);
  assert.doesNotMatch(withoutLoc, /Main Library Gate/);
});

test('calculateProfileCompletion and link formatters work cleanly', () => {
  const result = calculateProfileCompletion(sampleProfile, sampleContacts);
  assert.equal(result.percentage, 100);
  assert.equal(result.label, 'Complete');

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
});
