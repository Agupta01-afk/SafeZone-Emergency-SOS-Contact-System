import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

export interface ProviderCapabilitiesPayload {
  smsConfigured: boolean;
  smsProvider: 'twilio' | 'mock' | null;
  emailConfigured: boolean;
  emailProvider: 'resend' | 'smtp' | 'mock' | null;
  pushConfigured: boolean;
  emergencyServicesConfigured: boolean;
  testModeAvailable: boolean;
  mockProvidersActive: boolean;
}

export interface DeliveryOutcome {
  status: 'delivered' | 'failed' | 'unavailable';
  provider: string | null;
  providerMessageId: string | null;
  attempts: number;
  errorMessage: string | null;
}

export interface MockOutboxEntry {
  id: string;
  channel: 'email' | 'sms';
  to: string;
  subject?: string;
  body: string;
  status: 'delivered' | 'failed';
  createdAt: string;
}

const mockOutbox: MockOutboxEntry[] = [];
let mockFailTargets = new Set<string>();
let mockTransientOnceTargets = new Set<string>();

export function isMockProvidersEnabled(): boolean {
  return process.env.SAFEZONE_MOCK_PROVIDERS === 'true';
}

export function getMockOutbox(): MockOutboxEntry[] {
  return [...mockOutbox];
}

export function resetMockHarness(options?: {
  failTargets?: string[];
  transientOnceTargets?: string[];
}): void {
  mockOutbox.length = 0;
  mockFailTargets = new Set((options?.failTargets ?? []).map((v) => v.trim()));
  mockTransientOnceTargets = new Set(
    (options?.transientOnceTargets ?? []).map((v) => v.trim())
  );
}

export function getProviderCapabilities(): ProviderCapabilitiesPayload {
  if (isMockProvidersEnabled()) {
    return {
      smsConfigured: true,
      smsProvider: 'mock',
      emailConfigured: true,
      emailProvider: 'mock',
      pushConfigured: false,
      emergencyServicesConfigured: false,
      testModeAvailable: true,
      mockProvidersActive: true,
    };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();

  const emailProvider: 'resend' | 'smtp' | null =
    resendKey && emailFrom
      ? 'resend'
      : smtpHost && emailFrom
      ? 'smtp'
      : null;

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const smsProvider: 'twilio' | null =
    twilioSid && twilioToken && twilioFrom ? 'twilio' : null;

  return {
    smsConfigured: Boolean(smsProvider),
    smsProvider,
    emailConfigured: Boolean(emailProvider),
    emailProvider,
    pushConfigured: false,
    emergencyServicesConfigured: false,
    testModeAvailable: true,
    mockProvidersActive: false,
  };
}

async function attemptSendEmailOnce(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ ok: boolean; transient: boolean; provider: string; messageId?: string; error?: string }> {
  if (isMockProvidersEnabled()) {
    if (mockTransientOnceTargets.has(params.to)) {
      mockTransientOnceTargets.delete(params.to);
      return {
        ok: false,
        transient: true,
        provider: 'mock',
        error: 'Simulated transient provider timeout (attempt 1).',
      };
    }
    if (mockFailTargets.has(params.to)) {
      mockOutbox.unshift({
        id: `mock_fail_${crypto.randomUUID()}`,
        channel: 'email',
        to: params.to,
        subject: params.subject,
        body: params.text,
        status: 'failed',
        createdAt: new Date().toISOString(),
      });
      return {
        ok: false,
        transient: false,
        provider: 'mock',
        error: 'Simulated recipient rejection by mock email provider.',
      };
    }
    const id = `mock_email_${crypto.randomUUID()}`;
    mockOutbox.unshift({
      id,
      channel: 'email',
      to: params.to,
      subject: params.subject,
      body: params.text,
      status: 'delivered',
      createdAt: new Date().toISOString(),
    });
    return { ok: true, transient: false, provider: 'mock', messageId: id };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim();

  if (resendKey && emailFrom) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.to],
          subject: params.subject,
          text: params.text,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (response.ok) {
        return {
          ok: true,
          transient: false,
          provider: 'resend',
          messageId: payload.id || `resend_${Date.now()}`,
        };
      }
      return {
        ok: false,
        transient: response.status >= 500 || response.status === 429,
        provider: 'resend',
        error: payload.message || `Email provider returned status ${response.status}.`,
      };
    } catch {
      return {
        ok: false,
        transient: true,
        provider: 'resend',
        error: 'Network error connecting to Resend API.',
      };
    }
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  if (smtpHost && emailFrom) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure,
        auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
      });
      const info = await transporter.sendMail({
        from: emailFrom,
        to: params.to,
        subject: params.subject,
        text: params.text,
      });
      return {
        ok: true,
        transient: false,
        provider: 'smtp',
        messageId: info.messageId || `smtp_${Date.now()}`,
      };
    } catch (err) {
      return {
        ok: false,
        transient: true,
        provider: 'smtp',
        error: err instanceof Error ? err.message : 'SMTP delivery failed.',
      };
    }
  }

  return {
    ok: false,
    transient: false,
    provider: 'unconfigured',
    error: 'Email delivery is not configured on this server.',
  };
}

export async function deliverEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<DeliveryOutcome> {
  const caps = getProviderCapabilities();
  if (!caps.emailConfigured) {
    return {
      status: 'unavailable',
      provider: null,
      providerMessageId: null,
      attempts: 0,
      errorMessage:
        'Email provider is not configured (set RESEND_API_KEY + EMAIL_FROM or SMTP_HOST + EMAIL_FROM).',
    };
  }

  let attempts = 0;
  let lastResult = await attemptSendEmailOnce(params);
  attempts += 1;

  if (!lastResult.ok && lastResult.transient) {
    lastResult = await attemptSendEmailOnce(params);
    attempts += 1;
  }

  if (lastResult.ok) {
    return {
      status: 'delivered',
      provider: lastResult.provider,
      providerMessageId: lastResult.messageId ?? null,
      attempts,
      errorMessage: null,
    };
  }

  return {
    status: 'failed',
    provider: lastResult.provider,
    providerMessageId: null,
    attempts,
    errorMessage: lastResult.error || 'Email delivery failed.',
  };
}

async function attemptSendSmsOnce(params: {
  to: string;
  body: string;
}): Promise<{ ok: boolean; transient: boolean; provider: string; messageId?: string; error?: string }> {
  if (isMockProvidersEnabled()) {
    if (mockTransientOnceTargets.has(params.to)) {
      mockTransientOnceTargets.delete(params.to);
      return {
        ok: false,
        transient: true,
        provider: 'mock',
        error: 'Simulated transient SMS gateway error (attempt 1).',
      };
    }
    if (mockFailTargets.has(params.to)) {
      mockOutbox.unshift({
        id: `mock_sms_fail_${crypto.randomUUID()}`,
        channel: 'sms',
        to: params.to,
        body: params.body,
        status: 'failed',
        createdAt: new Date().toISOString(),
      });
      return {
        ok: false,
        transient: false,
        provider: 'mock',
        error: 'Simulated carrier rejection by mock SMS provider.',
      };
    }
    const id = `mock_sms_${crypto.randomUUID()}`;
    mockOutbox.unshift({
      id,
      channel: 'sms',
      to: params.to,
      body: params.body,
      status: 'delivered',
      createdAt: new Date().toISOString(),
    });
    return { ok: true, transient: false, provider: 'mock', messageId: id };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!sid || !token || !fromNumber) {
    return {
      ok: false,
      transient: false,
      provider: 'unconfigured',
      error: 'SMS delivery is not configured on this server.',
    };
  }

  try {
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const formBody = new URLSearchParams({
      To: params.to,
      From: fromNumber,
      Body: params.body,
    });

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };
    if (response.ok) {
      return {
        ok: true,
        transient: false,
        provider: 'twilio',
        messageId: payload.sid || `twilio_${Date.now()}`,
      };
    }
    return {
      ok: false,
      transient: response.status >= 500 || response.status === 429,
      provider: 'twilio',
      error: payload.message || `SMS provider returned status ${response.status}.`,
    };
  } catch {
    return {
      ok: false,
      transient: true,
      provider: 'twilio',
      error: 'Network error connecting to Twilio SMS API.',
    };
  }
}

export async function deliverSms(params: {
  to: string;
  body: string;
}): Promise<DeliveryOutcome> {
  const caps = getProviderCapabilities();
  if (!caps.smsConfigured) {
    return {
      status: 'unavailable',
      provider: null,
      providerMessageId: null,
      attempts: 0,
      errorMessage:
        'SMS provider is not configured (set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER).',
    };
  }

  let attempts = 0;
  let lastResult = await attemptSendSmsOnce(params);
  attempts += 1;

  if (!lastResult.ok && lastResult.transient) {
    lastResult = await attemptSendSmsOnce(params);
    attempts += 1;
  }

  if (lastResult.ok) {
    return {
      status: 'delivered',
      provider: lastResult.provider,
      providerMessageId: lastResult.messageId ?? null,
      attempts,
      errorMessage: null,
    };
  }

  return {
    status: 'failed',
    provider: lastResult.provider,
    providerMessageId: null,
    attempts,
    errorMessage: lastResult.error || 'SMS delivery failed.',
  };
}
