import { apiRequest } from './authApi'

export type CenterClinic = {
  id: string
  name: string
  description: string | null
  branchId: string | null
  branchName: string | null
  status: 'active' | 'closed'
  createdAt: string
  updatedAt: string
}

export type CenterBranch = {
  id: string
  name: string
  status: 'active' | 'closed'
}

export type CenterIndividualRole = 'doctor' | 'receptionist' | 'accountant'

export type CenterIndividual = {
  membershipId: string
  userId: string
  fullName: string
  email: string | null
  role: CenterIndividualRole
  status: 'invited' | 'active' | 'suspended'
  doctorId: string | null
  licenseNumber: string | null
  branchId: string | null
  branchName: string | null
  clinicIds: string[]
  clinicNames: string[]
  createdAt: string
}

export type MedicalCenter = {
  id: string
  displayName: string
  slug: string
  status: string
  timezone: string
  currencyCode: string
  countryCode: string | null
  clinics: CenterClinic[]
  branches: CenterBranch[]
  individuals: CenterIndividual[]
}

export type InitializeCenterInput = {
  tenantId: string
  displayName: string
  reason: string
}

export type CreateCenterClinicInput = {
  name: string
  description?: string
  branchId?: string
  reason: string
}

export type ProvisionCenterIndividualInput = {
  fullName: string
  email: string
  role: CenterIndividualRole
  branchId?: string
  jobTitle?: string
  licenseNumber?: string
  clinicIds?: string[]
  reason: string
}

export type ProvisionCenterIndividualResult = {
  individual: CenterIndividual
  activationToken: string
  expiresAt: string
}

export const centerApi = {
  get: () => apiRequest<MedicalCenter>('/platform/center'),

  initialize: (input: InitializeCenterInput) =>
    apiRequest<MedicalCenter>('/platform/center', { method: 'POST', body: input }),

  createClinic: (input: CreateCenterClinicInput) =>
    apiRequest<CenterClinic>('/platform/center/clinics', { method: 'POST', body: input }),

  updateClinic: (
    clinicId: string,
    input: Partial<Omit<CreateCenterClinicInput, 'reason'>> & { status?: 'active' | 'closed'; reason: string },
  ) =>
    apiRequest<CenterClinic>(`/platform/center/clinics/${clinicId}`, {
      method: 'PATCH',
      body: input,
    }),

  provisionIndividual: (input: ProvisionCenterIndividualInput) =>
    apiRequest<ProvisionCenterIndividualResult>('/platform/center/individuals', {
      method: 'POST',
      body: input,
    }),
}
