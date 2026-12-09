-- SafeZone Supabase SQL Migration
-- Purpose:
--   1. Enable Row Level Security (RLS) and owner-only policies on existing tables:
--      public.profiles, public.contacts, public.sos_drafts
--   2. Create public.safety_settings to persist Safety Setup preferences and optional
--      student campus/phone details without altering existing tables.
--   3. Optionally auto-create a profile row on auth.users signup (handles email confirmation).
--
-- Safe to run multiple times (idempotent).

-- ============================================================================
-- 1. Enable RLS on existing tables
-- ============================================================================
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sos_drafts ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. RLS Policies for public.profiles (owner = auth.uid())
-- ============================================================================
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 3. RLS Policies for public.contacts (owner = auth.uid())
-- ============================================================================
DROP POLICY IF EXISTS "Users can view own contacts" ON public.contacts;
CREATE POLICY "Users can view own contacts"
  ON public.contacts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own contacts" ON public.contacts;
CREATE POLICY "Users can insert own contacts"
  ON public.contacts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own contacts" ON public.contacts;
CREATE POLICY "Users can update own contacts"
  ON public.contacts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own contacts" ON public.contacts;
CREATE POLICY "Users can delete own contacts"
  ON public.contacts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 4. RLS Policies for public.sos_drafts (owner = auth.uid())
-- ============================================================================
DROP POLICY IF EXISTS "Users can view own sos_drafts" ON public.sos_drafts;
CREATE POLICY "Users can view own sos_drafts"
  ON public.sos_drafts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own sos_drafts" ON public.sos_drafts;
CREATE POLICY "Users can insert own sos_drafts"
  ON public.sos_drafts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own sos_drafts" ON public.sos_drafts;
CREATE POLICY "Users can update own sos_drafts"
  ON public.sos_drafts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own sos_drafts" ON public.sos_drafts;
CREATE POLICY "Users can delete own sos_drafts"
  ON public.sos_drafts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 5. New table: public.safety_settings (stores Safety Setup & preferences)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.safety_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL DEFAULT '',
  campus_info text NOT NULL DEFAULT '',
  use_initials_avatar boolean NOT NULL DEFAULT false,
  include_timestamp_in_draft boolean NOT NULL DEFAULT true,
  auto_select_high_priority boolean NOT NULL DEFAULT true,
  location_sharing_preference text NOT NULL DEFAULT 'manual'
    CHECK (location_sharing_preference IN ('manual', 'prompt_browser')),
  message_template_tone text NOT NULL DEFAULT 'standard'
    CHECK (message_template_tone IN ('standard', 'concise')),
  draft_confirmation_alerts boolean NOT NULL DEFAULT true,
  default_contact_ids text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.safety_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own safety_settings" ON public.safety_settings;
CREATE POLICY "Users can view own safety_settings"
  ON public.safety_settings FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own safety_settings" ON public.safety_settings;
CREATE POLICY "Users can insert own safety_settings"
  ON public.safety_settings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own safety_settings" ON public.safety_settings;
CREATE POLICY "Users can update own safety_settings"
  ON public.safety_settings FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 6. Auto-create profile row when a new user registers
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''), split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
