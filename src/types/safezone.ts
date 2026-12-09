export type ContactPriority = 'High' | 'Medium' | 'Low';

export type NotificationPreference = 'sms' | 'email' | 'both' | 'manual_only';

export interface TrustedContact {
  id: string;
  user_id: string;
  name: string;
  relationship: string;
  country_code: string;
  phone: string;
  email: string;
  notification_preference: NotificationPreference;
  priority: ContactPriority;
  sort_order: number;
}

export interface StudentProfile {
  user_id: string;
  display_name: string;
  email: string;
  phone: string;
  campus_info: string;
  use_initials_avatar: boolean;
  has_recovery_key?: boolean;
  recovery_key_updated_at?: string | null;
  pending_email?: string | null;
  pending_email_expires_at?: number | null;
  created_at?: string;
  last_sign_in_at?: string;
}

export interface SafetyPreferences {
  include_timestamp_in_draft: boolean;
  auto_select_high_priority: boolean;
  location_sharing_preference: 'manual' | 'prompt_browser';
  message_template_tone: 'standard' | 'concise';
  draft_confirmation_alerts: boolean;
  default_contact_ids: string[];
}

export interface SosDraft {
  id: string;
  user_id: string;
  message: string;
  location_text: string;
  created_at: string;
}

export interface ProviderCapabilities {
  smsConfigured: boolean;
  smsProvider: 'twilio' | 'mock' | null;
  emailConfigured: boolean;
  emailProvider: 'resend' | 'smtp' | 'mock' | null;
  pushConfigured: boolean;
  emergencyServicesConfigured: boolean;
  testModeAvailable: boolean;
  mockProvidersActive: boolean;
}

export type SosAlertMode = 'live' | 'test';

export type SosAlertStatus =
  | 'scheduled'
  | 'cancelled'
  | 'dispatching'
  | 'completed'
  | 'partial_failure'
  | 'failed'
  | 'unavailable';

export type DeliveryStatus =
  | 'pending'
  | 'delivered'
  | 'failed'
  | 'unavailable'
  | 'simulated'
  | 'cancelled';

export interface SosAlertDelivery {
  id: string;
  alert_id: string;
  contact_id: string | null;
  recipient_name: string;
  recipient_relationship: string;
  recipient_target: string;
  channel: 'sms' | 'email';
  status: DeliveryStatus;
  provider: string | null;
  provider_message_id: string | null;
  attempts: number;
  error_message: string | null;
  updated_at: string;
}

export interface SosAlertRecord {
  id: string;
  user_id: string;
  idempotency_key: string;
  mode: SosAlertMode;
  status: SosAlertStatus;
  message: string;
  location_included: boolean;
  location_summary: string;
  cancel_deadline: number;
  created_at: string;
  dispatched_at: string | null;
  deliveries: SosAlertDelivery[];
}

export interface ActivityNotification {
  id: string;
  title: string;
  description: string;
  created_at: string;
  read: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}
