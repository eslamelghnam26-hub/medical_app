-- Single medical center with multiple clinics/specialties.
-- Forward-only and additive. Existing tenants remain only as the technical
-- isolation unit; this table pins the one user-facing medical center.
-- Egypt defaults are stored at the center level, so shared data is not mutated.

CREATE TABLE medical_centers (
  -- Fixed primary key guarantees exactly one user-facing medical center.
  center_id uuid PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  tenant_id uuid NOT NULL UNIQUE REFERENCES tenants(tenant_id) ON DELETE RESTRICT,
  display_name text NOT NULL,
  country_code char(2) NOT NULL DEFAULT 'EG',
  timezone varchar(64) NOT NULL DEFAULT 'Africa/Cairo',
  currency_code char(3) NOT NULL DEFAULT 'EGP',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT medical_centers_country_chk CHECK (country_code = 'EG'),
  CONSTRAINT medical_centers_timezone_chk CHECK (timezone = 'Africa/Cairo'),
  CONSTRAINT medical_centers_currency_chk CHECK (currency_code = 'EGP')
);

CREATE TRIGGER medical_centers_set_updated_at
  BEFORE UPDATE ON medical_centers
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

REVOKE ALL ON medical_centers FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON medical_centers TO eyadaty_platform_role;

-- Supabase enables RLS on public tables by default.
DROP POLICY IF EXISTS platform_runtime_all ON public.medical_centers;
CREATE POLICY platform_runtime_all ON public.medical_centers
  FOR ALL TO eyadaty_platform_role USING (true) WITH CHECK (true);

-- A doctor may work across more than one clinic. departments remains the
-- clinic/specialty registry; doctors.department_id stays as the primary clinic
-- for backward compatibility with existing clinical records.
ALTER TABLE doctors
  ADD COLUMN IF NOT EXISTS clinic_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];

UPDATE doctors
   SET clinic_ids = ARRAY[department_id]::uuid[]
 WHERE department_id IS NOT NULL
   AND cardinality(clinic_ids) = 0;

CREATE INDEX IF NOT EXISTS doctors_tenant_clinic_ids_idx
  ON doctors USING gin (clinic_ids);

COMMENT ON TABLE medical_centers IS 'Single user-facing medical center; tenant_id remains a technical isolation boundary.';
COMMENT ON COLUMN doctors.clinic_ids IS 'Clinic/department IDs the doctor is assigned to; validated by the application.';

-- Reception and doctors need a limited clinic-aware doctor directory for
-- booking without receiving staff management authority.
INSERT INTO permissions (code, scope, description)
VALUES ('tenant.doctors.directory.read', 'tenant', 'Read the clinic-aware doctor directory for booking')
ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
  FROM roles r
  CROSS JOIN permissions p
 WHERE r.scope = 'tenant'
   AND r.name IN ('tenant_owner', 'doctor', 'receptionist')
   AND p.code = 'tenant.doctors.directory.read'
ON CONFLICT DO NOTHING;
