# Comprehensive Application and Authorization Test Report

**Date:** 2026-12-17
**Application:** عيادتي برو / Eyadaty Pro clinic SaaS
**Deployed demo:** `https://medical-app-sigma-six.vercel.app`
**Repository:** `eslamelghnam26-hub/medical_app`

---

## 1. Scope and safety boundaries

This report covers the full functional and authorization testing requested for the clinic SaaS application:

- Every deployed demo account (9 accounts) was exercised in a **read-only** mode against the shared Supabase-backed Vercel deployment.
- Every write/CRUD workflow was exercised against the **disposable local backend** (isolated PostgreSQL + Fastify + Vite), never against shared Supabase data.
- No cost, plan upgrade, domain purchase, or paid action was performed.
- No Supabase schema, data, or migration was changed.
- No secret, `.env`, API key, password, TOTP secret, or activation token is reproduced in this report.
- Platform-owner MFA was not enrolled or written; authentication testing used the existing synthetic fixtures only.
- No new commit or push was made without separate permission.

### Credentials artifacts

The requested credential files remain available outside the repository and were not modified by this test campaign:

- `C:\Users\marma\OneDrive\Desktop\test\eyadaty-login-accounts.docx`
- `C:\Users\marma\OneDrive\Desktop\test\eyadaty-login-accounts.txt`

---

## 2. Test environments

| Environment | Purpose | Data safety |
|---|---|---|
| Deployed Vercel demo | Login, `/auth/me`, route/permission matrix, safe navigation, tab/filter/refresh clicks, dialog open/close, logout | Read-only; no shared Supabase mutations |
| Disposable local backend (`backend/scripts/e2e-live-server.ts`) | Full create/update/delete/clinical/billing workflows | Isolated synthetic PostgreSQL; discarded after run |
| Mock-based Playwright E2E (`e2e/`) | Cross-browser UI regression (Chromium, Firefox, WebKit) | Local mocks only |
| Frontend unit tests (`vitest`) | Component/page logic | No external data |
| Backend unit/API tests (`tests/unit`, `tests/api`) | App composition, health, security headers, OpenAPI, primitives | No external data |
| Backend integration tests (`tests/integration`) | Embedded PostgreSQL, migrations, RLS, clinical/access closures | Isolated embedded PostgreSQL |

---

## 3. Suite-level results

| Suite | Command | Result |
|---|---|---|
| Frontend unit tests | `npm run test` | **PASS** — 22 files, 120 tests |
| Frontend lint | `npm run lint` | **PASS** — no warnings |
| Production build | `npm run build` | **PASS** — TypeScript + Vite production build |
| Mock E2E (3 browsers) | `npx playwright test` | **PASS** — 12/12 (serial workers for stability) |
| Live role/auth suite | `npx playwright test -c playwright.live.config.ts liveRoles.pw.ts` | **PASS** — 6/6 tests |
| Live workflow suite | `npx playwright test -c playwright.live.config.ts workflows.pw.ts` | **PASS** — 5/5 tests |
| Backend typecheck | `npm --prefix backend run typecheck` | **PASS** |
| Backend lint | `npm --prefix backend run lint` | **PASS** |
| Backend unit/API tests | `npm --prefix backend run test:unit` | **PASS** — 9 files, 46 tests |
| Backend integration tests | `npm --prefix backend run test:integration` | **PASS** — 15 files, 117 tests |
| OpenAPI sync | `npm --prefix backend run openapi:check` | **PASS** — document in sync |
| Secret scan | `npm run security:scan` | **PASS** — 8 rules |
| Vercel read-only matrix | `npx playwright test -c playwright.vercel.config.ts` | **PASS** — 27/27 (Chromium 9, Firefox 9, WebKit 9) |
| Deployed health/ready | `GET /api/v1/health`, `GET /api/v1/ready` | **PASS** — both 200 |

---

## 4. Account and role coverage

### 4.1 Deployed demo accounts (9)

| Account key | Expected scope | Expected role/permissions | Coverage |
|---|---|---|---|
| `platformOwner` | platform | full platform permissions | owner dashboard, all six sections, safe dialogs, billing read-only |
| `platformSuperAdmin` | platform | support/audit/users/plans/subscriptions view; no tenant/payments manage | owner dashboard, permitted sections only, billing hidden |
| `clinicOwner` | tenant_staff | `tenant_owner` | settings, patients, reception, billing unavailable; clinical record only if owner-clinician enabled |
| `clinicOwner2` | tenant_staff | `tenant_owner` | same matrix as `clinicOwner` in second tenant |
| `doctorOne` | tenant_staff | `doctor` | dashboard, patients, record, prescriptions, labs |
| `doctorTwo` | tenant_staff | `doctor` | same as `doctorOne` |
| `reception` | tenant_staff | `receptionist` | reception, patients; directory-only fields |
| `nurse` | tenant_staff | `nurse` | dashboard via `tenant.encounters.support`, patients |
| `accountant` | tenant_staff | `accountant` | billing route only; billing screen is provider-unavailable |

### 4.2 Disposable local synthetic accounts

| Fixture key | Role | Workflow coverage |
|---|---|---|
| `platformOwner` | `platform_owner` | plans, subscriptions, tenants, owners, billing tasks, audit |
| `platformSuperAdmin` | `platform_super_admin` | support-only navigation and API denial |
| `tenantOwner` | `tenant_owner` | settings, staff, doctors, patients, appointments, owner-clinician record access |
| `doctor` | `doctor` | full clinical workflow, prescriptions, labs |
| `receptionist` | `receptionist` | check-in, directory booking, redacted reasons |
| `soloOwner` | `tenant_owner` | Solo-mode clinical authority and Multi-switch denial |
| invited nurse | `nurse` | invitation, activation, first login, permission override, revocation |

### 4.3 Live role/auth suite vectors (`liveRoles.pw.ts`)

- Platform owner: MFA wrong-code denial, successful TOTP, owner-only billing access.
- Platform super admin: support-only navigation and denied owner-only APIs.
- Tenant owner: MFA login, multi-clinic switching, tenant isolation.
- Doctor: no MFA prompt, owned clinical notes only, record access allowed.
- Receptionist: directory-only fields, clinical reads denied, notes redacted.
- Solo owner: logout, re-login, Solo clinical authority, denied after Multi switch.

---

## 5. Detailed test vectors

### 5.1 Platform owner — disposable local backend

- Owner login with TOTP; wrong-code rejection and fresh-step retry.
- All six owner sections reachable: overview, clinics, subscriptions, users, payments, audit.
- Plan creation with code/name/price/currency/trial/interval/features/doctor/patient limits.
- Second plan creation and archive; archived state visible.
- Subscription assignment to Alpha with future expiry.
- Subscription suspend/reactivate with audited reasons.
- Subscription history panel shows the suspend reason.
- Tenant creation with initial plan and trial subscription.
- Global platform search filters tenants.
- Tenant edit, details panel, owner-clinician toggle.
- Tenant suspend/reactivate with reasons and status badges.
- Alpha owner-clinician enablement for the clinical-record workflow.
- Clinic owner creation, one-time activation token display, activation with password.
- New owner suspend/reactivate and session invalidation messaging.
- Billing: provider-not-configured warning, refund disabled, invoice issue from stored plan data.
- Billing tasks: expire overdue subscriptions, create renewal invoices, scan pending notifications.
- Audit section contains the reasons recorded during the workflow.

### 5.2 Platform super admin — disposable local backend

- Support-only sections remain visible; payments section hidden.
- Direct API access to tenant billing invoices returns 403.
- No page errors during navigation.

### 5.3 Clinic settings — disposable local backend

- Settings profile load and refresh.
- Clinic mode change to Solo after linking the owner doctor profile.
- Branch create/edit/suspend/reactivate.
- Department create/edit/suspend/reactivate.
- Doctor create/edit/license revision/deactivate/reactivate.
- Doctor profile linked to the tenant owner user.
- Staff invitation, one-time activation token, activation page, first login.
- Staff edit, suspend, reactivate.
- Staff access revocation; server stores `suspended` + `revoked_at`.
- Permission override grant and deny, with re-selection refresh.
- Permission override removal for both effects.
- Billing tab read-only while no provider is configured.
- Audit tab contains settings/branch/staff/override/revocation entries.

### 5.4 Patient, appointment, and clinical record — disposable local backend

- Patient registration with demographics, national ID, and reason.
- Three owner bookings assigned to the synthetic doctor.
- Reception directory view: appointment reasons redacted to `—`.
- Reception check-in and queue refresh.
- Reception cancel-dialog dismissal (`تراجع`).
- Reception booking without doctor; doctor picker empty due to permission gap.
- Doctor dashboard date filter and appointment queue.
- Doctor call (`استدعاء`) and start visit (`بدء زيارة`).
- Clinical note dialog close/reopen/save; note persisted and visible in timeline.
- Encounter detail API confirms saved note body.
- Diagnosis create with ICD-10 code and primary flag.
- Prescription creation attempt on draft encounter is blocked by the server (`ENCOUNTER_NOT_SIGNED`).
- Lab order creation and status transition to `in_progress`.
- Allergy create, verify, and correction attempt.
- Vital signs create (`systolic_bp`).
- Document metadata link performed by tenant owner; doctor read-only view.
- Print button invokes stubbed `window.print`.
- Encounter signing with recent-auth step-up and read-only confirmation.
- Draft-only action buttons hidden after signing.
- Prescription seeded through API after signing, then UI item add and prescription signing.
- Appointment complete, no-show, and cancel workflows.
- Signed record remains accessible at the same URL.

### 5.5 Prescriptions and labs pages — disposable local backend

- Prescription status filter, refresh, and record navigation.
- Amendment dialog with void action and confirmed amendment.
- Voided prescription visible after filter reset.
- Lab order status transition to completed.
- Lab result recording, preliminary state, verification, and correction copy.
- Result filters for verified/preliminary.
- Record navigation from lab row.

### 5.6 Deployed Vercel read-only matrix

For each of the 9 accounts across Chromium/Firefox/WebKit where practical:

- Login and `/auth/me` scope/permission assertions.
- Direct navigation to every tenant route; allowed routes render, denied routes show the forbidden screen.
- Platform owners: all permitted sections, search, safe dialog open/close, billing provider warning, refund disabled.
- Tenant staff: patients search, new-patient/booking dialog open/close, record tabs and stubbed print where allowed.
- Dashboard/reception date filter and refresh.
- Prescriptions/labs filters, refresh, and safe dialog open/close.
- Settings section navigation and refresh for owners.
- Logout and return to login.

**Result:** PASS — 27/27 across Chromium, Firefox, and WebKit (9 accounts × 3 browsers).

### 5.7 Backend integration coverage (`tests/integration`)

- Migration application and schema integrity (14 tests).
- Tenant isolation and cross-tenant denial (12 tests).
- RLS coverage and policy enforcement (3 tests).
- Clinic management: branches, departments, staff, doctors, settings (13 tests).
- Clinical core and hardening: encounters, notes, diagnoses, prescriptions, labs, vitals, allergies.
- Phase 7/8 records and patient portal flows.
- Billing Phase 9: invoices, payments, provider-absent behavior.
- Platform management and platform-owner MFA.
- Bootstrap CLI and access-closure rehearsals.

**Result:** PASS — 15 files, 117 tests.

### 5.8 Mock cross-browser E2E (`e2e/`)

- Patient portal ignores tampered patient identifiers and shows only server-authorized data.
- Patient portal sends messages only to the server-selected patient.
- Patient record tabs show API-backed allergies, observations, and document metadata.
- Print uses the loaded record data and carries an honest disclaimer.

**Result:** PASS — 12/12 across Chromium, Firefox, and WebKit. The suite was switched to serial workers after parallel browser load caused Chromium-only initial-load flakes; the same tests pass deterministically in isolation and serially.

---

## 6. Findings and defects

### F-01 — Prescription creation is impossible through the UI (High)

The clinical record shows `وصفة جديدة` only while the encounter is draft, but `POST /tenant/prescriptions` requires a signed encounter (`ENCOUNTER_NOT_SIGNED`). After signing, the UI hides the button because the record is read-only. There is therefore no UI path to create a prescription.

**Evidence:** local workflow blocks the draft attempt with the server message, then signs the encounter and seeds a draft prescription through the API to continue item/sign/amend testing.

**Suggested fix:** allow draft prescriptions for the active encounter, or expose prescription creation after signing through a non-read-only pathway.

### F-02 — Allergy correction does not supersede the original (High)

The `تسجيل تصحيح` dialog opens for an existing allergy, but the submit handler never sends `supersedesId`. The result is a new independent allergy; the original remains active and unmarked.

**Evidence:** local workflow creates `البنسلين`, verifies it, then “corrects” it to `البنسلين (مؤكد)`; both remain active and no `تم تصحيحها` appears.

**Suggested fix:** pass the selected allergy id as `supersedesId` and mark the original superseded.

### F-03 — Receptionist cannot assign a doctor when booking (High)

Reception can open `موعد جديد`, but the doctor list comes from `/tenant/doctors`, which requires `tenant.doctors.view`. Reception lacks that permission, so the picker contains only `بدون طبيب محدد`.

**Evidence:** local workflow asserts the doctor option is absent and books an unassigned appointment.

**Suggested fix:** provide a reception-scoped doctor lookup endpoint or include minimal doctor options in the appointment-booking payload.

### F-04 — Document-linking permission matrix gap (Medium)

The document-link button requires `tenant.patients.update`, but the clinical record route requires `tenant.encounters.sign`. Doctors have the latter but not the former; owners/reception have the former but normally not the latter. By default no role can both open the record and link documents.

**Evidence:** doctor sees no `ربط مستند` button; owner is forbidden from the record until platform owner-clinician + Solo mode + linked owner doctor profile are enabled.

**Suggested fix:** gate document linking by `tenant.patients.documents.manage` (or a dedicated permission) available to roles that can open the record.

### F-05 — Note body is not rendered in the encounter list or print sheet (Medium)

A saved clinical note appears in the timeline only as `chief_complaint · <id>`. The encounter list and print sheet do not render the note body, although the encounter detail API returns it.

**Evidence:** local workflow verifies the body through `GET /tenant/encounters/:id` after the UI omits it.

**Suggested fix:** include notes in the record’s encounter sections or fetch the selected encounter detail for display/print.

### F-06 — Revoked staff still shows action buttons (Medium)

Revocation stores `status = suspended` plus `revoked_at`, but the UI hides actions only for `status === revoked`. Revoked memberships still show edit/reactivate/revoke buttons.

**Evidence:** local workflow asserts the server state and observes the buttons remain.

**Suggested fix:** hide or disable actions when `revokedAt` is set, or map revoked memberships to a distinct UI state.

### F-07 — Staff permission detail does not refresh after save/remove (Low/Medium)

After granting or removing a permission override, the announcement is correct but the selected employee’s override list is stale until the employee is re-selected.

**Evidence:** local workflow re-selects the employee to force `loadStaffDetail`.

**Suggested fix:** reload staff detail after successful override mutation.

### F-08 — Post-signature corrections have no UI pathway (Medium)

The backend supports correction notes/diagnoses with `supersedesId`, but the signed record is read-only in the UI and offers no correction controls for notes or diagnoses.

**Evidence:** after signing, note/diagnosis/prescription/lab/vitals draft actions are hidden; only prescription amendment exists.

**Suggested fix:** expose explicit correction flows for signed encounters.

### F-09 — Deployed settings loader can remain stale after rapid hash navigation (Low)

During the Vercel matrix, one clinic-owner settings visit remained in `جارٍ تحميل البيانات من الخادم...` after several direct hash route changes. A fresh mount/reload loaded reliably.

**Evidence:** Vercel Chromium matrix; local disposable backend did not reproduce.

**Suggested fix:** cancel/abort in-flight settings loads on unmount and reset loading state when the route changes.

---

## 7. Verified authorization behavior

The following authorization boundaries were verified and behaved correctly:

- Tenant isolation across Alpha/Beta/Solo fixtures.
- Reception directory-only patient fields and redacted appointment reasons.
- Doctor ownership enforcement for clinical notes and mutations.
- Platform super admin denial of owner-only billing APIs.
- Route-level forbidden screens derived from server permissions.
- MFA-required privileged accounts on the disposable backend and MFA-disabled deployed demo.
- One-time activation tokens for staff and clinic owners.
- Permission override grant/deny enforcement.
- Billing provider absence disables checkout/refund paths.

---

## 8. Limitations and not tested

- No payment provider was configured; checkout, refund, and live payment flows were not exercised.
- No real patient data was used; all clinical data was synthetic.
- No Supabase mutation, migration, or schema change was performed.
- No domain purchase, plan upgrade, or paid action was performed.
- Platform-owner MFA enrollment/TOTP writing was not performed.
- Native print dialogs were stubbed, not rendered.
- Document upload/storage was not exercised; only metadata linking was tested.
- The deployed Vercel matrix is read-only by design; write workflows were validated only on the disposable local backend.

---

## 9. Reproduction commands

```powershell
# Frontend unit tests
npm run test

# Mock E2E across Chromium/Firefox/WebKit
npx playwright test

# Disposable local live role/auth suite
npx playwright test -c playwright.live.config.ts liveRoles.pw.ts

# Disposable local full workflow suite
npx playwright test -c playwright.live.config.ts workflows.pw.ts

# Backend checks
npm --prefix backend run typecheck
npm --prefix backend run lint
npm --prefix backend run test:unit
npm --prefix backend run test:integration
npm --prefix backend run openapi:check

# Deployed demo read-only matrix
npx playwright test -c playwright.vercel.config.ts

# Deployed health/ready
Invoke-WebRequest https://medical-app-sigma-six.vercel.app/api/v1/health
Invoke-WebRequest https://medical-app-sigma-six.vercel.app/api/v1/ready
```

---

## 10. Final summary

The application was exercised across **333 automated tests** plus static/build/security checks:

- 120 frontend unit tests
- 46 backend unit/API tests
- 117 backend integration tests
- 12 mock cross-browser E2E tests
- 6 disposable-local live role/auth tests
- 5 disposable-local full workflow tests
- 27 deployed-demo read-only authorization/navigation tests (9 accounts × 3 browsers)

All suites pass. Build, lint, typecheck, OpenAPI sync, secret scan, and deployed health/ready checks also pass.

Authorization boundaries behaved correctly: tenant isolation, role-based route access, server-derived permissions, MFA-gated privileged flows, one-time activation tokens, permission overrides, and provider-absent billing safety all held under test.

Nine functional/UX findings were recorded (Section 6). The most important are:

1. No UI pathway exists to create a prescription (draft UI blocked by server; signed UI hidden).
2. Allergy correction creates a duplicate instead of superseding the original.
3. Reception cannot assign a doctor when booking because the doctor list is permission-denied.
4. Document linking is split across incompatible role permissions by default.

No shared Supabase data was modified, no paid action was performed, and no secret was exposed in this report or the test artifacts. Generated Playwright traces/videos/screenshots containing session cookies were removed after the campaign.

---

## 11. Addendum — single Egyptian medical center redesign (2026-12-18)

### 11.1 Scope delivered

- One medical center only: the platform-owner route now renders `MedicalCenterAdminPage`, with Egyptian center labels and no center-switching SaaS surface. The legacy platform-owner page and APIs remain on disk but are not routed into the active owner UI.
- Egypt defaults are visible and tested: `EG`, `Africa/Cairo`, `EGP (ج.م)`, `lang="ar-EG"`, and `ar-EG` date formatting. Playwright contexts now use `ar-EG` / `Africa/Cairo`.
- Center admin can register clinics/specialties and center-wide reception/accounting staff, or doctors assigned to one or more clinics. Activation tokens are returned once and stored as hashes server-side.
- Reception now chooses a clinic first; the doctor list is filtered by that clinic. `tenant.doctors.directory.read` provides a limited directory projection without license numbers. This addresses finding F-03 at the API/UI level; the deployed demo was not rerun after this redesign.
- Appointments carry `departmentId` and are validated server-side against doctor clinic assignments (`DOCTOR_CLINIC_ASSIGNMENT_INVALID`).
- Logout remains available in `OwnerShell` and was re-tested in unit and browser contracts.

### 11.2 Validation results

| Check | Result |
| --- | --- |
| Frontend unit tests (`npm run test`) | PASS — 24 files, 128 tests |
| Backend tests (`npm --prefix backend test`) | PASS — 25 files, 168 tests |
| Mock cross-browser E2E (`npx playwright test`) | PASS — 18/18 (6 tests × Chromium/Firefox/WebKit) |
| Frontend typecheck (`npx tsc -b`) | PASS |
| Frontend lint (`npm run lint`) | PASS |
| Production build (`npm run build`) | PASS |
| Backend typecheck/lint | PASS |
| OpenAPI sync (`npm --prefix backend run openapi:check`) | PASS |
| Secret scan (`npm run security:scan`) | PASS — 8 rules |

New suites include `tests/MedicalCenterAdminPage.test.tsx` (6 tests), `backend/tests/integration/medicalCenter.test.ts` (5 tests), and `e2e/medicalCenter.pw.ts` (2 browser contracts across three engines).

### 11.3 Boundaries preserved

- Forward-only migration `backend/migrations/0016_single_medical_center.sql` was authored but **not applied to Supabase**.
- No Supabase schema/data/migration was changed, no deployment was made, and no commit/push was performed.
- Platform-owner MFA enrollment/TOTP writing was not attempted.
- Credential files were preserved. No secrets, `.env` values, API keys, passwords, TOTP secrets, or activation tokens appear in this report or logs. Tokens shown in tests are synthetic.
- The earlier request to delete trial records remains unresolved: exact scope and explicit approval are still required before any Supabase record is deleted or merged.

### 11.4 Reproduction commands

```powershell
npm run test
npx playwright test
npx tsc -b --pretty false
npm run lint
npm run build
npm --prefix backend run typecheck
npm --prefix backend run lint
npm --prefix backend test
npm --prefix backend run openapi
npm --prefix backend run openapi:check
npm run security:scan
```