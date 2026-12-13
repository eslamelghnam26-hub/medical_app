import type { AuthContext } from './context.js'
import type { Membership } from './store.js'
import { withTenantTransaction } from '../db/client.js'
import { getPermissionOverrides, getRolePermissionCodes } from './store.js'
import { applyOverrides, OWNER_CLINICIAN_PERMISSIONS } from './permissions.js'

/**
 * Single source of truth for tenant permissions. Both request guards and
 * /auth/me use this resolver so the UI never receives rights the server would
 * not enforce.
 *
 * Owner clinical authority is valid only when all of the following are true:
 *   1. the membership is an active tenant_owner membership;
 *   2. the tenant is in Solo mode;
 *   3. the platform feature flag is enabled; and
 *   4. the owner has an active linked doctor profile.
 *
 * Multi mode disables owner clinical authority without deleting the owner's
 * doctor profile, records, or historical links. Explicit tenant deny overrides
 * still apply last.
 */
export async function resolveTenantPermissions(
  context: AuthContext,
  tenantId: string,
  userId: string,
  membership: Membership,
): Promise<string[]> {
  const roleCodes = await getRolePermissionCodes(context.pools.platform, membership.roleId)
  const ownerClinical =
    membership.roleName === 'tenant_owner' &&
    membership.membershipStatus === 'active' &&
    (await ownerClinicianReady(context, tenantId, userId))
  const baseCodes = ownerClinical ? [...roleCodes, ...OWNER_CLINICIAN_PERMISSIONS] : roleCodes
  const overrides = await withTenantTransaction(context.pools.tenant, tenantId, (client) =>
    getPermissionOverrides(client, tenantId, userId),
  )
  return applyOverrides(baseCodes, overrides)
}

async function ownerClinicianReady(context: AuthContext, tenantId: string, userId: string): Promise<boolean> {
  const result = await context.pools.platform.query<{ enabled: boolean; clinicMode: string }>(
    `SELECT owner_clinician_enabled AS enabled, clinic_mode AS "clinicMode"
       FROM tenants
      WHERE tenant_id = $1 AND deleted_at IS NULL`,
    [tenantId],
  )
  const tenant = result.rows[0]
  if (!tenant?.enabled || tenant.clinicMode !== 'solo') return false
  const doctor = await withTenantTransaction(context.pools.tenant, tenantId, (client) =>
    client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM doctors
          WHERE tenant_id = $1 AND user_id = $2
            AND status = 'active' AND deleted_at IS NULL
       ) AS exists`,
      [tenantId, userId],
    ),
  )
  return Boolean(doctor.rows[0]?.exists)
}
