import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Pool, PoolClient, QueryResultRow } from 'pg'
import { withTenantTransaction } from '../db/client.js'
import type { AuthContext, AuthenticatedUser } from '../auth/context.js'
import { insertPlatformAudit } from '../auth/store.js'
import { hmacHex, randomToken, tokenHash } from '../lib/crypto.js'
import { AppError } from '../lib/errors.js'
import type {
  CreateCenterClinicInput,
  CreateCenterIndividualInput,
  InitializeCenterInput,
  UpdateCenterClinicInput,
} from '../schemas/center.js'

type Queryable = Pool | PoolClient

type CenterRow = {
  centerId: string
  tenantId: string
  displayName: string
  countryCode: string
  timezone: string
  currencyCode: string
  tenantStatus: string
  createdAt: Date
  updatedAt: Date
}

type BranchRow = {
  branchId: string
  name: string
  status: string
  isMain: boolean
}

type ClinicRow = {
  clinicId: string
  name: string
  description: string | null
  branchId: string | null
  branchName: string | null
  status: string
  createdAt: Date
  updatedAt: Date
}

type IndividualRow = {
  membershipId: string
  userId: string
  roleName: string
  status: string
  branchId: string | null
  branchName: string | null
  jobTitle: string | null
  doctorId: string | null
  licenseNumber: string | null
  clinicIds: string[] | null
  primaryClinicId: string | null
  createdAt: Date
}

type UserIdentityRow = {
  userId: string
  fullName: string
  primaryEmail: string | null
}

function fail(status: number, code: string, message: string): never {
  throw new AppError({ status, code, message })
}

async function one<T extends QueryResultRow>(db: Queryable, text: string, params: unknown[] = []): Promise<T | null> {
  const result = await db.query<T>(text, params)
  return result.rows[0] ?? null
}

async function many<T extends QueryResultRow>(db: Queryable, text: string, params: unknown[] = []): Promise<T[]> {
  const result = await db.query<T>(text, params)
  return result.rows
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function adminId(auth: AuthenticatedUser): string {
  if (!auth.platformAdmin || auth.platformAdmin.status !== 'active') {
    fail(403, 'PLATFORM_FORBIDDEN', 'هذه الصلاحية مخصصة لمالك المركز.')
  }
  return auth.platformAdmin.platformAdminId
}

function adminUserId(auth: AuthenticatedUser): string {
  if (!auth.userId) fail(403, 'PLATFORM_FORBIDDEN', 'هذه الصلاحية مخصصة لمالك المركز.')
  return auth.userId
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string })?.code === '23505'
}

function mapWriteError(error: unknown, code: string, message: string): never {
  if (isUniqueViolation(error)) fail(409, code, message)
  throw error
}

function clinicDto(row: ClinicRow) {
  return {
    id: row.clinicId,
    name: row.name,
    description: row.description,
    branchId: row.branchId,
    branchName: row.branchName,
    status: row.status,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  }
}

async function insertTenantAudit(
  client: PoolClient,
  input: {
    tenantId: string
    actorId: string
    action: string
    entityType: string
    entityId?: string | null
    reason: string
    beforeJson?: unknown
    afterJson?: unknown
  },
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (tenant_id, user_id, action, entity_type, entity_id, reason, before_json, after_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
    [
      input.tenantId,
      input.actorId,
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.reason,
      input.beforeJson === undefined ? null : JSON.stringify(input.beforeJson),
      input.afterJson === undefined ? null : JSON.stringify(input.afterJson),
    ],
  )
}

export function createMedicalCenterService(context: AuthContext) {
  const { pools, config } = context

  async function getCenterRow(): Promise<CenterRow> {
    const row = await one<CenterRow>(
      pools.platform,
      `SELECT c.center_id AS "centerId", c.tenant_id AS "tenantId", c.display_name AS "displayName",
              c.country_code AS "countryCode", c.timezone, c.currency_code AS "currencyCode",
              t.status AS "tenantStatus", c.created_at AS "createdAt", c.updated_at AS "updatedAt"
         FROM medical_centers c
         JOIN tenants t ON t.tenant_id = c.tenant_id AND t.deleted_at IS NULL
        LIMIT 1`,
    )
    if (!row) {
      fail(404, 'MEDICAL_CENTER_NOT_FOUND', 'المركز الطبي غير مُعدّ بعد. راجع إعدادات النظام.')
    }
    return row
  }

  async function assertBranch(client: PoolClient, tenantId: string, branchId?: string | null): Promise<void> {
    if (!branchId) return
    const row = await one(
      client,
      `SELECT branch_id FROM branches
        WHERE tenant_id = $1 AND branch_id = $2 AND status = 'active' AND deleted_at IS NULL`,
      [tenantId, branchId],
    )
    if (!row) fail(400, 'INVALID_BRANCH_REFERENCE', 'الفرع المحدد غير صالح.')
  }

  async function assertClinics(client: PoolClient, tenantId: string, clinicIds: string[]): Promise<void> {
    if (!clinicIds.length) return
    if (new Set(clinicIds).size !== clinicIds.length) {
      fail(400, 'DUPLICATE_CLINIC_ASSIGNMENT', 'العيادة اتكررت في قائمة التعيين.')
    }
    const row = await one<{ total: string }>(
      client,
      `SELECT count(DISTINCT department_id)::text AS total
         FROM departments
        WHERE tenant_id = $1 AND department_id = ANY($2::uuid[])
          AND status = 'active' AND deleted_at IS NULL`,
      [tenantId, clinicIds],
    )
    if (Number(row?.total ?? 0) !== clinicIds.length) {
      fail(400, 'INVALID_CLINIC_ASSIGNMENT', 'إحدى العيادات المختارة غير صالحة أو مقفولة.')
    }
  }

  const service = {
    async initialize(request: FastifyRequest, reply: FastifyReply, input: InitializeCenterInput) {
      const adminIdValue = adminId(request.auth!)
      try {
        await withPlatformTransactionLocal(pools.platform, async (client) => {
          await client.query("SELECT set_config('app.current_admin_id', $1, true)", [adminIdValue])
          const tenant = await one<{ tenantId: string }>(
            client,
            'SELECT tenant_id AS "tenantId" FROM tenants WHERE tenant_id = $1 AND deleted_at IS NULL',
            [input.tenantId],
          )
          if (!tenant) fail(404, 'TENANT_NOT_FOUND', 'العيادة المحددة غير موجودة.')
          const before = await one<{ displayName: string; tenantId: string }>(
            client,
            'SELECT display_name AS "displayName", tenant_id AS "tenantId" FROM medical_centers LIMIT 1',
          )
          await client.query(
            `INSERT INTO medical_centers (tenant_id, display_name)
             VALUES ($1, $2)
             ON CONFLICT (center_id) DO UPDATE
                SET tenant_id = EXCLUDED.tenant_id,
                    display_name = EXCLUDED.display_name,
                    country_code = 'EG',
                    timezone = 'Africa/Cairo',
                    currency_code = 'EGP',
                    updated_at = now()`,
            [input.tenantId, input.displayName],
          )
          await insertPlatformAudit(client, {
            adminId: adminIdValue,
            action: 'medical_center_initialized',
            targetType: 'medical_center',
            targetId: input.tenantId,
            reason: input.reason,
            beforeJson: before,
            afterJson: { tenantId: input.tenantId, displayName: input.displayName },
          })

        })
        reply.code(200)
        return await service.get()
      } catch (error) {
        return mapWriteError(error, 'MEDICAL_CENTER_CONFLICT', 'تعذر إعداد المركز الطبي.')
      }
    },

    async get() {
      const center = await getCenterRow()
      const branches = await withTenantTransaction(pools.tenant, center.tenantId, (client) =>
        many<BranchRow>(
          client,
          `SELECT branch_id AS "branchId", name, status, is_main AS "isMain"
             FROM branches
            WHERE tenant_id = $1 AND deleted_at IS NULL
            ORDER BY is_main DESC, name ASC`,
          [center.tenantId],
        ),
      )
      const clinics = await withTenantTransaction(pools.tenant, center.tenantId, (client) =>
        many<ClinicRow>(
          client,
          `SELECT d.department_id AS "clinicId", d.name, d.description, d.branch_id AS "branchId",
                  b.name AS "branchName", d.status, d.created_at AS "createdAt", d.updated_at AS "updatedAt"
             FROM departments d
             LEFT JOIN branches b ON b.branch_id = d.branch_id
            WHERE d.tenant_id = $1 AND d.deleted_at IS NULL
            ORDER BY d.name ASC`,
          [center.tenantId],
        ),
      )
      const individuals = await withTenantTransaction(pools.tenant, center.tenantId, (client) =>
        many<IndividualRow>(
          client,
          `SELECT m.membership_id AS "membershipId", m.user_id AS "userId", r.name AS "roleName",
                  m.status, m.branch_id AS "branchId", b.name AS "branchName", m.job_title AS "jobTitle",
                  d.doctor_id AS "doctorId", d.license_number AS "licenseNumber", d.clinic_ids AS "clinicIds",
                  m.department_id AS "primaryClinicId", m.created_at AS "createdAt"
             FROM tenant_memberships m
             JOIN roles r ON r.role_id = m.role_id AND r.scope = 'tenant'
             LEFT JOIN branches b ON b.branch_id = m.branch_id
             LEFT JOIN doctors d ON d.tenant_id = m.tenant_id AND d.user_id = m.user_id AND d.deleted_at IS NULL
            WHERE m.tenant_id = $1 AND m.status <> 'revoked'
            ORDER BY m.created_at DESC`,
          [center.tenantId],
        ),
      )
      const userIds = [...new Set(individuals.map((row) => row.userId))]
      const usersResult = userIds.length
        ? await pools.platform.query<UserIdentityRow>(
            `SELECT user_id AS "userId", full_name AS "fullName", primary_email AS "primaryEmail"
               FROM users WHERE user_id = ANY($1::uuid[])`,
            [userIds],
          )
        : { rows: [] as UserIdentityRow[] }
      const users = new Map(usersResult.rows.map((row) => [row.userId, row]))
      const clinicNames = new Map(clinics.map((clinic) => [clinic.clinicId, clinic.name]))

      return {
        id: center.centerId,
        displayName: center.displayName,
        slug: center.tenantId,
        status: center.tenantStatus,
        timezone: center.timezone,
        currencyCode: center.currencyCode,
        countryCode: center.countryCode,
        branches: branches.map((branch) => ({
          id: branch.branchId,
          name: branch.name,
          status: branch.status,
        })),
        clinics: clinics.map(clinicDto),
        individuals: individuals.map((row) => {
          const clinicIds =
            row.roleName === 'doctor'
              ? row.clinicIds?.length
                ? row.clinicIds
                : row.primaryClinicId
                  ? [row.primaryClinicId]
                  : []
              : []
          return {
            membershipId: row.membershipId,
            userId: row.userId,
            fullName: users.get(row.userId)?.fullName ?? row.jobTitle ?? '—',
            email: users.get(row.userId)?.primaryEmail ?? null,
            role: row.roleName,
            status: row.status,
            doctorId: row.doctorId,
            licenseNumber: row.licenseNumber,
            branchId: row.branchId,
            branchName: row.branchName,
            clinicIds,
            clinicNames: clinicIds.map((id) => clinicNames.get(id)).filter((name): name is string => Boolean(name)),
            createdAt: iso(row.createdAt),
          }
        }),
      }
    },

    async createClinic(request: FastifyRequest, input: CreateCenterClinicInput) {
      const center = await getCenterRow()
      const adminIdValue = adminId(request.auth!)
      const actorId = adminUserId(request.auth!)
      try {
        const created = await withTenantTransaction(pools.tenant, center.tenantId, async (client) => {
          await assertBranch(client, center.tenantId, input.branchId)
          const row = await one<ClinicRow>(
            client,
            `INSERT INTO departments (tenant_id, branch_id, name, description, status, created_by, updated_by)
             VALUES ($1, $2, $3, $4, 'active', $5, $5)
             RETURNING department_id AS "clinicId", branch_id AS "branchId", name, description, status,
                       created_at AS "createdAt", updated_at AS "updatedAt"`,
            [center.tenantId, input.branchId ?? null, input.name, input.description ?? null, actorId],
          )
          const branch = input.branchId
            ? await one<{ name: string }>(
                client,
                'SELECT name FROM branches WHERE tenant_id = $1 AND branch_id = $2',
                [center.tenantId, input.branchId],
              )
            : null
          await insertTenantAudit(client, {
            tenantId: center.tenantId,
            actorId,
            action: 'center_clinic_registered',
            entityType: 'department',
            entityId: row!.clinicId,
            reason: input.reason,
            afterJson: clinicDto({ ...row!, branchName: branch?.name ?? null }),
          })
          return clinicDto({ ...row!, branchName: branch?.name ?? null })
        })
        await insertPlatformAudit(pools.platform, {
          adminId: adminIdValue,
          action: 'center_clinic_registered',
          targetType: 'medical_center_clinic',
          targetId: created.id,
          reason: input.reason,
          afterJson: created,
        })
        return created
      } catch (error) {
        return mapWriteError(error, 'CLINIC_CONFLICT', 'توجد عيادة بنفس الاسم.')
      }
    },

    async updateClinic(request: FastifyRequest, clinicId: string, input: UpdateCenterClinicInput) {
      const center = await getCenterRow()
      const adminIdValue = adminId(request.auth!)
      const actorId = adminUserId(request.auth!)
      try {
        const updated = await withTenantTransaction(pools.tenant, center.tenantId, async (client) => {
          const before = await one<ClinicRow>(
            client,
            `SELECT department_id AS "clinicId", branch_id AS "branchId", name, description, status,
                    created_at AS "createdAt", updated_at AS "updatedAt"
               FROM departments
              WHERE tenant_id = $1 AND department_id = $2 AND deleted_at IS NULL`,
            [center.tenantId, clinicId],
          )
          if (!before) fail(404, 'CLINIC_NOT_FOUND', 'العيادة غير موجودة.')
          const nextBranchId = input.branchId !== undefined ? input.branchId : before.branchId
          await assertBranch(client, center.tenantId, nextBranchId)
          const row = await one<ClinicRow>(
            client,
            `UPDATE departments
                SET name = $3, branch_id = $4, description = $5,
                    status = $6, updated_by = $7, updated_at = now()
              WHERE tenant_id = $1 AND department_id = $2 AND deleted_at IS NULL
              RETURNING department_id AS "clinicId", branch_id AS "branchId", name, description, status,
                        created_at AS "createdAt", updated_at AS "updatedAt"`,
            [
              center.tenantId,
              clinicId,
              input.name ?? before.name,
              nextBranchId ?? null,
              input.description !== undefined ? input.description : before.description,
              input.status ?? before.status,
              actorId,
            ],
          )
          const branch = row!.branchId
            ? await one<{ name: string }>(
                client,
                'SELECT name FROM branches WHERE tenant_id = $1 AND branch_id = $2',
                [center.tenantId, row!.branchId],
              )
            : null
          const dto = clinicDto({ ...row!, branchName: branch?.name ?? null })
          await insertTenantAudit(client, {
            tenantId: center.tenantId,
            actorId,
            action: 'center_clinic_updated',
            entityType: 'department',
            entityId: clinicId,
            reason: input.reason,
            beforeJson: clinicDto(before),
            afterJson: dto,
          })
          return dto
        })
        await insertPlatformAudit(pools.platform, {
          adminId: adminIdValue,
          action: 'center_clinic_updated',
          targetType: 'medical_center_clinic',
          targetId: clinicId,
          reason: input.reason,
          afterJson: updated,
        })
        return updated
      } catch (error) {
        return mapWriteError(error, 'CLINIC_CONFLICT', 'تعذر تحديث العيادة.')
      }
    },

    async provisionIndividual(request: FastifyRequest, input: CreateCenterIndividualInput) {
      const center = await getCenterRow()
      const adminIdValue = adminId(request.auth!)
      const actorId = adminUserId(request.auth!)
      const email = input.email.trim().toLowerCase()
      const token = randomToken(32)
      const expiresAt = new Date(Date.now() + 24 * 3_600_000)
      let createdUserId: string | null = null

      try {
        await withTenantTransaction(pools.tenant, center.tenantId, async (client) => {
          await assertBranch(client, center.tenantId, input.branchId)
          if (input.role === 'doctor') {
            await assertClinics(client, center.tenantId, input.clinicIds ?? [])
          }
        })

        createdUserId = await withPlatformTransactionLocal(pools.platform, async (client) => {
          const duplicate = await one<{ total: string }>(
            client,
            'SELECT count(*)::text AS total FROM users WHERE lower(primary_email::text) = $1',
            [email],
          )
          if (Number(duplicate?.total ?? 0) > 0) {
            fail(409, 'INDIVIDUAL_CONFLICT', 'توجد هوية مستخدم بهذا البريد الإلكتروني بالفعل.')
          }
          const user = await one<{ userId: string }>(
            client,
            `INSERT INTO users (full_name, primary_email, status)
             VALUES ($1, $2, 'active') RETURNING user_id::text AS "userId"`,
            [input.fullName, email],
          )
          await client.query(
            `INSERT INTO identities (user_id, provider, provider_key, password_hash)
             VALUES ($1, 'password', $2, NULL)`,
            [user!.userId, hmacHex(config.SESSION_PEPPER, `identity:${email}`)],
          )
          await client.query(
            `INSERT INTO account_activations
               (tenant_id, user_id, token_hash, purpose, expires_at, invited_by_user_id, invited_by_admin_id)
             VALUES ($1, $2, $3, 'tenant_staff_activation', $4, $5, $6)`,
            [center.tenantId, user!.userId, tokenHash(token, config.SESSION_PEPPER), expiresAt, actorId, adminIdValue],
          )
          return user!.userId
        })

        const individual = await withTenantTransaction(pools.tenant, center.tenantId, async (client) => {
          const role = await one<{ roleId: string }>(
            client,
            `SELECT role_id AS "roleId" FROM roles
              WHERE scope = 'tenant' AND name = $1 AND name IN ('doctor', 'receptionist', 'accountant')`,
            [input.role],
          )
          if (!role) fail(400, 'INVALID_ROLE', 'نوع الحساب غير صالح.')
          const clinicIds = input.role === 'doctor' ? (input.clinicIds ?? []) : []
          await assertClinics(client, center.tenantId, clinicIds)
          const membership = await one<{ membershipId: string; createdAt: Date }>(
            client,
            `INSERT INTO tenant_memberships
               (tenant_id, user_id, role_id, branch_id, department_id, job_title, status, invited_by)
             VALUES ($1, $2, $3, $4, $5, $6, 'invited', $7)
             RETURNING membership_id AS "membershipId", created_at AS "createdAt"`,
            [
              center.tenantId,
              createdUserId,
              role.roleId,
              input.branchId ?? null,
              clinicIds[0] ?? null,
              input.jobTitle ?? null,
              actorId,
            ],
          )
          let doctorId: string | null = null
          if (input.role === 'doctor') {
            const doctor = await one<{ doctorId: string }>(
              client,
              `INSERT INTO doctors
                 (tenant_id, user_id, branch_id, department_id, license_number, display_name, status,
                  clinic_ids, created_by, updated_by)
               VALUES ($1, $2, $3, $4, $5, $6, 'active', $7::uuid[], $8, $8)
               RETURNING doctor_id AS "doctorId"`,
              [
                center.tenantId,
                createdUserId,
                input.branchId ?? null,
                clinicIds[0] ?? null,
                input.licenseNumber ?? null,
                input.fullName,
                clinicIds,
                actorId,
              ],
            )
            doctorId = doctor?.doctorId ?? null
          }
          await insertTenantAudit(client, {
            tenantId: center.tenantId,
            actorId,
            action: 'center_individual_registered',
            entityType: 'membership',
            entityId: membership?.membershipId ?? null,
            reason: input.reason,
            afterJson: {
              userId: createdUserId,
              role: input.role,
              clinicIds,
              doctorId,
              status: 'invited',
            },
          })
          return {
            membershipId: membership?.membershipId ?? '',
            userId: createdUserId!,
            fullName: input.fullName,
            email,
            role: input.role,
            status: 'invited',
            doctorId,
            licenseNumber: input.role === 'doctor' ? (input.licenseNumber ?? null) : null,
            branchId: input.branchId ?? null,
            branchName: null,
            clinicIds,
            clinicNames: [],
            createdAt: iso(membership?.createdAt),
          }
        })

        await insertPlatformAudit(pools.platform, {
          adminId: adminIdValue,
          action: 'center_individual_registered',
          targetType: 'medical_center_individual',
          targetId: individual.membershipId,
          reason: input.reason,
          afterJson: { role: input.role, email, clinicIds: individual.clinicIds },
        })
        return {
          individual,
          activationToken: token,
          expiresAt: expiresAt.toISOString(),
        }
      } catch (error) {
        if (createdUserId) {
          await withPlatformTransactionLocal(pools.platform, async (client) => {
            await client.query('DELETE FROM account_activations WHERE user_id = $1 AND consumed_at IS NULL', [
              createdUserId,
            ])
            await client.query('DELETE FROM identities WHERE user_id = $1', [createdUserId])
            await client.query('DELETE FROM users WHERE user_id = $1', [createdUserId])
          }).catch(() => undefined)
        }
        return mapWriteError(error, 'INDIVIDUAL_CONFLICT', 'تعذر تسجيل الفرد؛ تحقق من البريد والعيادات المختارة.')
      }
    },
  }

  return service
}

async function withPlatformTransactionLocal<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

export type MedicalCenterService = ReturnType<typeof createMedicalCenterService>
