export type ContactPriority = 'High' | 'Medium' | 'Low';

/**
 * Matches Supabase `contacts` table:
 * id, user_id, name, phone, priority
 */
export interface TrustedContact {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  priority: ContactPriority;
}

/**
 * Matches Supabase `profiles` table (`user_id`, `display_name`)
 * enriched with authenticated user metadata (`email`, `created_at`, `last_sign_in_at`)
 * and optional `safety_settings` fields (`phone`, `campus_info`, `use_initials_avatar`).
 */
export interface StudentProfile {
  user_id: string;
  display_name: string;
  email: string;
  phone: string;
  campus_info: string;
  use_initials_avatar: boolean;
  created_at?: string;
  last_sign_in_at?: string;
}

/**
 * Persisted in `public.safety_settings` table (see supabase/migrations/001_safezone_setup.sql).
 */
export interface SafetyPreferences {
  include_timestamp_in_draft: boolean;
  auto_select_high_priority: boolean;
  location_sharing_preference: 'manual' | 'prompt_browser';
  message_template_tone: 'standard' | 'concise';
  draft_confirmation_alerts: boolean;
  default_contact_ids: string[];
}

/**
 * Matches Supabase `sos_drafts` table:
 * id, user_id, message, location_text, created_at
 */
export interface SosDraft {
  id: string;
  user_id: string;
  message: string;
  location_text: string;
  created_at: string;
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
