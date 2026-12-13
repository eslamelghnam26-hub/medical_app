-- Phase A-I access closure. Forward-only and additive; applied migrations remain
-- untouched. This migration adds:
--   * authentication/security audit events for tenant and platform identities;
--   * a hashed, single-use platform-administrator invitation channel;
--   * granular patient directory/clinical permissions for least privilege;
--   * a validated Solo/Multi clinic mode with preserved transition history.
-- No patient or clinical history is deleted. Multi mode only disables the
-- owner-clinician feature flag; it does not remove records or prior ownership.

-- ---------------------------------------------------------------------------
-- Authentication and security audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE auth_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(user_id) ON DELETE SET NULL,
  tenant_id uuid REFERENCES tenants(tenant_id) ON DELETE SET NULL,
  platform_admin_id uuid REFERENCES platform_admins(platform_admin_id) ON DELETE SET NULL,
  session_id uuid REFERENCES sessions(session_id) ON DELETE SET NULL,
  event_type varchar(64) NOT NULL,
  outcome varchar(16) NOT NULL DEFAULT 'success',
  reason text,
  ip_hash varchar(128),
  user_agent_hash varchar(128),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_events_outcome_chk CHECK (outcome IN ('success', 'failure', 'denied')),
  CONSTRAINT auth_events_type_chk CHECK (event_type ~ '^[a-z][a-z0-9_.-]{2,63}$')
);

CREATE INDEX auth_events_user_created_idx ON auth_events (user_id, created_at DESC);
CREATE INDEX auth_events_tenant_created_idx ON auth_events (tenant_id, created_at DESC);
CREATE INDEX auth_events_type_created_idx ON auth_events (event_type, created_at DESC);

-- ---------------------------------------------------------------------------
-- Platform administrator invitation. Tokens are stored only as hashes and are
-- single-use, short-lived, and independent from clinic activation records.
-- ---------------------------------------------------------------------------
CREATE TABLE platform_admin_invitations (
  invitation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  role_name varchar(40) NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  invited_by_admin_id uuid REFERENCES platform_admins(platform_admin_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_admin_invitations_role_chk
    CHECK (role_name IN ('platform_owner', 'platform_super_admin'))
);

CREATE UNIQUE INDEX platform_admin_invitations_open_user_uq
  ON platform_admin_invitations (user_id)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;
CREATE INDEX platform_admin_invitations_created_idx
  ON platform_admin_invitations (created_at DESC);

-- ---------------------------------------------------------------------------
-- Clinic mode. Existing owner-clinician tenants keep their previous intent, but
-- effective authority is additionally checked against an active owner doctor
-- profile in the application resolver.
-- ---------------------------------------------------------------------------
ALTER TABLE tenants ADD COLUMN clinic_mode varchar(16) NOT NULL DEFAULT 'multi';
ALTER TABLE tenants ADD COLUMN clinic_mode_updated_at timestamptz;
ALTER TABLE tenants ADD COLUMN clinic_mode_updated_by uuid REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE tenants ADD CONSTRAINT tenants_clinic_mode_chk
  CHECK (clinic_mode IN ('solo', 'multi'));

UPDATE tenants
   SET clinic_mode = CASE WHEN owner_clinician_enabled THEN 'solo' ELSE 'multi' END,
       clinic_mode_updated_at = now()
 WHERE clinic_mode = 'multi';

CREATE TABLE tenant_clinic_mode_history (
  history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(tenant_id) ON DELETE RESTRICT,
  from_mode varchar(16),
  to_mode varchar(16) NOT NULL,
  reason text NOT NULL,
  changed_by_user_id uuid REFERENCES users(user_id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_clinic_mode_history_mode_chk
    CHECK (from_mode IS NULL OR from_mode IN ('solo', 'multi')),
  CONSTRAINT tenant_clinic_mode_history_to_chk
    CHECK (to_mode IN ('solo', 'multi')),
  CONSTRAINT tenant_clinic_mode_history_reason_chk
    CHECK (length(trim(reason)) BETWEEN 8 AND 500)
);

CREATE INDEX tenant_clinic_mode_history_tenant_idx
  ON tenant_clinic_mode_history (tenant_id, created_at DESC);

INSERT INTO tenant_clinic_mode_history (tenant_id, from_mode, to_mode, reason, created_at)
SELECT tenant_id, NULL, clinic_mode, 'Backfilled by access closure migration', clinic_mode_updated_at
  FROM tenants
 WHERE clinic_mode_updated_at IS NOT NULL;

-- A mode change is auditable and validates the Solo prerequisites. Multi->Solo
-- requires an active owner membership with an active linked doctor profile.
-- Solo->Multi always disables owner-clinician authority while preserving all
-- clinical records and the owner's historical links.
CREATE OR REPLACE FUNCTION app.tenant_set_clinic_mode(
  p_tenant_id uuid,
  p_mode varchar,
  p_actor_user_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_current varchar(16);
BEGIN
  IF p_mode NOT IN ('solo', 'multi') THEN
    RAISE EXCEPTION 'Invalid clinic mode';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 8 OR length(trim(p_reason)) > 500 THEN
    RAISE EXCEPTION 'A clinic mode reason is required';
  END IF;

  SELECT clinic_mode INTO v_current
    FROM tenants
   WHERE tenant_id = p_tenant_id AND deleted_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  IF v_current = p_mode THEN
    RAISE EXCEPTION 'Clinic mode is unchanged';
  END IF;

  IF p_mode = 'solo' THEN
    IF NOT EXISTS (
      SELECT 1
        FROM tenant_memberships m
        JOIN roles r ON r.role_id = m.role_id AND r.scope = 'tenant' AND r.name = 'tenant_owner'
        JOIN doctors d ON d.tenant_id = m.tenant_id AND d.user_id = m.user_id
                       AND d.status = 'active' AND d.deleted_at IS NULL
       WHERE m.tenant_id = p_tenant_id AND m.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Solo mode requires an active owner doctor profile';
    END IF;
  END IF;

  UPDATE tenants
     SET clinic_mode = p_mode,
         clinic_mode_updated_at = now(),
         clinic_mode_updated_by = p_actor_user_id,
         owner_clinician_enabled = CASE WHEN p_mode = 'multi' THEN false ELSE owner_clinician_enabled END
   WHERE tenant_id = p_tenant_id;

  INSERT INTO tenant_clinic_mode_history
    (tenant_id, from_mode, to_mode, reason, changed_by_user_id)
  VALUES (p_tenant_id, v_current, p_mode, trim(p_reason), p_actor_user_id);
END
$$;

REVOKE ALL ON FUNCTION app.tenant_set_clinic_mode(uuid, varchar, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.tenant_set_clinic_mode(uuid, varchar, uuid, text) TO eyadaty_tenant_role;

-- ---------------------------------------------------------------------------
-- Least-privilege patient and appointment permissions
-- ---------------------------------------------------------------------------
INSERT INTO permissions (code, scope, description)
VALUES
  ('tenant.patients.directory.read', 'tenant', 'Read the administrative patient directory only'),
  ('tenant.patients.demographics.update', 'tenant', 'Update administrative patient demographics'),
  ('tenant.patients.clinical_record.read', 'tenant', 'Read a patient clinical record and timeline'),
  ('tenant.patients.allergies.read', 'tenant', 'Read patient allergies'),
  ('tenant.patients.observations.read', 'tenant', 'Read patient observations and vitals'),
  ('tenant.patients.documents.read', 'tenant', 'Read patient document metadata'),
  ('tenant.patients.documents.manage', 'tenant', 'Register and manage patient documents'),
  ('tenant.patients.medical_alert.read', 'tenant', 'Read medical alerts and allergy summaries'),
  ('tenant.appointments.clinical_notes.read', 'tenant', 'Read appointment clinical reason and notes')
ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description;

-- Reception must not retain broad clinical patient access. The directory
-- permission is administrative and is enforced by field-level DTO projection.
DELETE FROM role_permissions rp
 USING roles r, permissions p
 WHERE rp.role_id = r.role_id
   AND rp.permission_id = p.permission_id
   AND r.scope = 'tenant'
   AND r.name = 'receptionist'
   AND p.code = 'tenant.patients.read';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
CROSS JOIN permissions p
WHERE (
    r.scope = 'tenant' AND r.name = 'tenant_owner' AND p.code IN (
      'tenant.patients.directory.read', 'tenant.patients.demographics.update', 'tenant.patients.clinical_record.read',
      'tenant.patients.allergies.read', 'tenant.patients.observations.read',
      'tenant.patients.documents.read', 'tenant.patients.documents.manage',
      'tenant.patients.medical_alert.read', 'tenant.appointments.clinical_notes.read'
    )
  ) OR (
    r.scope = 'tenant' AND r.name = 'doctor' AND p.code IN (
      'tenant.patients.directory.read', 'tenant.patients.demographics.update', 'tenant.patients.clinical_record.read',
      'tenant.patients.allergies.read', 'tenant.patients.observations.read',
      'tenant.patients.documents.read', 'tenant.patients.medical_alert.read',
      'tenant.appointments.clinical_notes.read'
    )
  ) OR (
    r.scope = 'tenant' AND r.name = 'receptionist' AND p.code IN (
      'tenant.patients.directory.read', 'tenant.patients.demographics.update'
    )
  ) OR (
    r.scope = 'tenant' AND r.name = 'nurse' AND p.code IN (
      'tenant.patients.directory.read', 'tenant.patients.demographics.update', 'tenant.patients.clinical_record.read',
      'tenant.patients.allergies.read', 'tenant.patients.observations.read',
      'tenant.patients.documents.read', 'tenant.patients.medical_alert.read',
      'tenant.appointments.clinical_notes.read'
    )
  )
ON CONFLICT DO NOTHING;

-- Super Admin is a support role. It is explicitly not an owner-equivalent and
-- cannot manage plans, payments, invoices, or subscriptions, and it has no
-- impersonation or medical-data route. Platform Owner remains the only role
-- with commercial management rights.
DELETE FROM role_permissions rp
 USING roles r
 WHERE rp.role_id = r.role_id
   AND r.scope = 'platform'
   AND r.name = 'platform_super_admin';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
CROSS JOIN permissions p
WHERE r.scope = 'platform'
  AND r.name = 'platform_super_admin'
  AND p.code IN (
    'platform.audit.view', 'platform.tenants.view', 'platform.users.view',
    'platform.users.manage', 'platform.plans.view', 'platform.subscriptions.view',
    'platform.support.manage'
  )
ON CONFLICT DO NOTHING;

UPDATE permissions
   SET description = 'Manage support assistance without impersonation or medical-data access'
 WHERE code = 'platform.support.manage';

-- ---------------------------------------------------------------------------
-- Grants and RLS for the new platform-owned tables
-- ---------------------------------------------------------------------------
REVOKE ALL ON auth_events, platform_admin_invitations, tenant_clinic_mode_history FROM PUBLIC;

ALTER TABLE auth_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_admin_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_clinic_mode_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON auth_events TO eyadaty_platform_role;
GRANT SELECT, INSERT, UPDATE ON platform_admin_invitations TO eyadaty_platform_role;
GRANT SELECT, INSERT ON tenant_clinic_mode_history TO eyadaty_platform_role;
GRANT SELECT ON tenant_clinic_mode_history TO eyadaty_tenant_role;

DO $$
DECLARE
  target_table text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['auth_events', 'platform_admin_invitations'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS platform_runtime_all ON public.%I', target_table);
    EXECUTE format(
      'CREATE POLICY platform_runtime_all ON public.%I FOR ALL TO eyadaty_platform_role USING (true) WITH CHECK (true)',
      target_table
    );
  END LOOP;
END
$$;

DROP POLICY IF EXISTS tenant_runtime_read ON tenant_clinic_mode_history;
CREATE POLICY tenant_runtime_read ON tenant_clinic_mode_history
  FOR SELECT TO eyadaty_tenant_role
  USING (tenant_id = app.current_tenant_id());

-- The platform role holds an explicit SELECT grant on the mode history, so it
-- also needs a matching policy. Without this policy the grant is inert and
-- platform support silently reads zero rows.
DROP POLICY IF EXISTS platform_runtime_all ON tenant_clinic_mode_history;
CREATE POLICY platform_runtime_all ON tenant_clinic_mode_history
  FOR ALL TO eyadaty_platform_role USING (true) WITH CHECK (true);

COMMENT ON TABLE auth_events IS 'Append-only authentication and security events; no raw identifiers, tokens, or secrets are stored.';
COMMENT ON TABLE platform_admin_invitations IS 'Hashed single-use platform-administrator invitations; raw activation tokens are never persisted.';
COMMENT ON TABLE tenant_clinic_mode_history IS 'Append-only Solo/Multi clinic mode transition history.';
COMMENT ON COLUMN tenants.clinic_mode IS 'Validated clinic operating mode: solo or multi.';
COMMENT ON FUNCTION app.tenant_set_clinic_mode(uuid, varchar, uuid, text) IS 'Validated clinic-mode transition; Solo requires an active owner doctor profile, Multi disables owner-clinician authority.';
