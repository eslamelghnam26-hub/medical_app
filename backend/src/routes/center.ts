import type { FastifyInstance } from 'fastify'
import type { AuthContext } from '../auth/context.js'
import { requirePlatformPermission } from '../auth/guards.js'
import {
  centerClinicParamsSchema,
  createCenterClinicBodySchema,
  createCenterIndividualBodySchema,
  initializeCenterBodySchema,
  updateCenterClinicBodySchema,
} from '../schemas/center.js'
import { parseOrThrow } from '../schemas/validation.js'
import type { MedicalCenterService } from '../services/center.js'

export function createMedicalCenterRoutes(context: AuthContext, service: MedicalCenterService) {
  const viewCenter = { preHandler: requirePlatformPermission(context, ['platform.tenants.view']) }
  const manageCenter = { preHandler: requirePlatformPermission(context, ['platform.tenants.manage']) }
  const manageIndividuals = { preHandler: requirePlatformPermission(context, ['platform.users.manage']) }

  return async (app: FastifyInstance): Promise<void> => {
    app.get('/platform/center', viewCenter, async () => service.get())
    app.post('/platform/center', manageCenter, async (request, reply) =>
      service.initialize(request, reply, parseOrThrow(initializeCenterBodySchema, request.body)),
    )
    app.post('/platform/center/clinics', manageCenter, async (request, reply) => {
      reply.code(201)
      return service.createClinic(request, parseOrThrow(createCenterClinicBodySchema, request.body))
    })
    app.patch('/platform/center/clinics/:clinicId', manageCenter, async (request) => {
      const { clinicId } = parseOrThrow(centerClinicParamsSchema, request.params)
      return service.updateClinic(request, clinicId, parseOrThrow(updateCenterClinicBodySchema, request.body))
    })
    app.post('/platform/center/individuals', manageIndividuals, async (request, reply) => {
      reply.code(201)
      return service.provisionIndividual(request, parseOrThrow(createCenterIndividualBodySchema, request.body))
    })
  }
}
