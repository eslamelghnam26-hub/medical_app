import { z } from 'zod'

const uuid = z.string().uuid()
const reason = z.string().trim().min(8, 'A reason is required').max(500)
const clinicIdList = z.array(uuid).min(1).max(50)

export const centerParamsSchema = z.strictObject({ centerId: uuid })
export const centerClinicParamsSchema = z.strictObject({ clinicId: uuid })

export const initializeCenterBodySchema = z.strictObject({
  tenantId: uuid,
  displayName: z.string().trim().min(2).max(200),
  reason,
})

export const createCenterClinicBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  branchId: uuid.optional(),
  reason,
})

export const updateCenterClinicBodySchema = z
  .strictObject({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    branchId: uuid.nullable().optional(),
    status: z.enum(['active', 'closed']).optional(),
    reason,
  })
  .refine(
    (value) => Boolean(value.name || value.branchId !== undefined || value.description !== undefined || value.status),
    'At least one editable clinic field is required',
  )

export const createCenterIndividualBodySchema = z
  .strictObject({
    role: z.enum(['doctor', 'receptionist', 'accountant']),
    fullName: z.string().trim().min(2).max(200),
    email: z.string().trim().email().max(254),
    branchId: uuid.optional(),
    jobTitle: z.string().trim().max(120).optional(),
    licenseNumber: z.string().trim().min(3).max(80).optional(),
    clinicIds: clinicIdList.optional(),
    reason,
  })
  .superRefine((value, context) => {
    if (value.role === 'doctor' && !value.clinicIds?.length) {
      context.addIssue({
        code: 'custom',
        path: ['clinicIds'],
        message: 'A doctor must be assigned to at least one clinic',
      })
    }
    if (value.role !== 'doctor' && value.clinicIds?.length) {
      context.addIssue({
        code: 'custom',
        path: ['clinicIds'],
        message: 'Reception and accounting work center-wide',
      })
    }
  })

export type InitializeCenterInput = z.infer<typeof initializeCenterBodySchema>
export type CreateCenterClinicInput = z.infer<typeof createCenterClinicBodySchema>
export type UpdateCenterClinicInput = z.infer<typeof updateCenterClinicBodySchema>
export type CreateCenterIndividualInput = z.infer<typeof createCenterIndividualBodySchema>
