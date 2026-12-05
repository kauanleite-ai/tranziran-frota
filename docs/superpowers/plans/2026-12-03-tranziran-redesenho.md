# Tranziran Frota Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved operational redesign to the existing ERP without changing server-side permissions, photo custody, offline synchronization, or the P4 null-odometer fix.

**Architecture:** Keep App Router pages and Supabase actions as the sources of truth. Consolidate visual and navigation decisions in the existing shared shell and system components, then make the checklist review and OS queues clearer through pure presentation helpers and client components that reuse the existing mutations. No schema, RLS, RPC, production data, or deployment changes are in scope.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, Supabase clients already present, Vitest, Playwright scripts.

**Spec:** `C:\Users\kauan.leite\Downloads\Tranziran_Redesenho\Plano_Tranziran.md` and `C:\Users\kauan.leite\Downloads\Tranziran_Redesenho\Prototipo_Tranziran.html`

## Global Constraints

- Work only on branch `design/redesenho-checklist`; create local commits but do not push, deploy, or write to production.
- Preserve server-side module/sector grants, RLS, routes, existing server actions, photo validation/custody, offline idempotency, and synchronization.
- Preserve commit `4660a65` behavior: P4 uses the UI marker `0` but persists `km: null` and keeps evidence and attempt identity.
- Tests and visual evidence use fictional data and workspace-local caches/artifacts only.
- Use the approved light palette: canvas `#F1F4F8`, surface `#FFFFFF`, line `#DBE3ED`, ink `#172638`, secondary `#536579`, nav `#10233D`, action `#164B9A`.
- Maintain at least 44 px touch targets, visible keyboard focus, safe-area padding, textual status labels, and one primary action per operational state.

## Review Focus

- A non-admin must never gain a navigation destination from a visual refactor; tests cover module filtering and administration visibility.
- P4 must remain startable with “Não se aplica” and must still finalize with `km: null`; the focused P4 test remains in every acceptance run.
- Returning from review must keep checklist answers and photos in memory; the review helper is pure and the existing submission path remains unchanged.
- Offline replay must remain idempotent and must not duplicate checklist, photos, OS, or history; the complete offline and submission suites remain in acceptance.
- Queue filters, priority order, direct URL scope, and Carretas print grouping must keep using existing domain helpers and server authorization.

---

### Task 1: Shared visual system and permission-aware navigation

**Files:**
- Create: `src/lib/navigation-redesign.ts`
- Modify: `src/app/globals.css`
- Modify: `src/app/(authenticated)/layout.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/layout/Header.tsx`
- Modify: `src/components/system/mobile/MobileShell.tsx`
- Test: `tests/navigation-redesign.test.ts`

**Interfaces:**
- Consumes: `allowedModules: string[]`, `userPerfil?: string`, current pathname.
- Produces: `visibleNavigationSections(profile, allowedModules)` and `canShowAdministration(profile, allowedModules)`; shared shell tokens/classes used by all pages.

- [ ] **Step 1: Write failing navigation policy tests**

Assert that section links are filtered by real module codes, administration is admin-only, and a checklist-only profile sees inspection destinations without operational queues.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd test -- tests/navigation-redesign.test.ts`
Expected: FAIL because `navigation-redesign.ts` does not exist.

- [ ] **Step 3: Implement the policy and apply it to the shared shell**

Keep every existing href. Reorganize visible links by task, hide administration unless the policy allows it, add the first-focus skip link and main target, and update the shared header/sidebar/mobile shell to the approved hierarchy.

- [ ] **Step 4: Consolidate visual tokens and responsive interaction rules**

Replace competing R3 token values with the approved palette, 4 px spacing, 44 px controls, neutral panels, explicit focus, safe-area handling, and reduced-motion behavior. Do not alter data fetching or actions.

- [ ] **Step 5: Run focused and permission suites**

Run: `npm.cmd test -- tests/navigation-redesign.test.ts tests/entrada-dispositivo.test.ts tests/mobile-gestores.test.ts tests/user-management.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

Commit message: `style: consolida shell operacional do ERP`

### Task 2: Checklist review and explicit submission handoff

**Files:**
- Create: `src/lib/checklist-review.ts`
- Create: `src/components/mobile/MobileChecklistReview.tsx`
- Modify: `src/components/mobile/MobileChecklistWizard.tsx`
- Modify: `src/components/mobile/MobileChecklistClient.tsx`
- Test: `tests/checklist-review-redesign.test.ts`

**Interfaces:**
- Consumes: checklist categories, answer map, general notes, base-photo count, vehicle/profile/context summaries.
- Produces: `buildChecklistReview(categories, answers)` with per-category totals and defect/evidence summaries; review UI whose only submit action calls the existing `finalizar()` path.

- [ ] **Step 1: Write failing review summary tests**

Cover counts for Conforme, Reprovado and N/A, required evidence visibility, and P4 odometer label formatting.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd test -- tests/checklist-review-redesign.test.ts`
Expected: FAIL because the helper does not exist.

- [ ] **Step 3: Implement the pure summary and review component**

The component shows vehicle/context, category totals, defects with photo counts, and workflow responsibility. It exposes “Voltar para corrigir” and “Confirmar envio”.

- [ ] **Step 4: Insert review before the existing submission path**

Change the final checklist action to “Revisar e enviar”. It validates current pending requirements, opens review without clearing state, and calls the unchanged submission function only from “Confirmar envio”. Keep the P4 `0` marker and server null conversion untouched.

- [ ] **Step 5: Run focused checklist, photo, P4 and offline suites**

Run: `npm.cmd test -- tests/checklist-review-redesign.test.ts tests/checklist-finalizacao-p4.test.ts tests/checklist-fotos-reenvio.test.ts tests/checklist-submission-attempt.test.ts tests/checklist-finalization.test.ts tests/offline/offline-engine.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

Commit message: `feat: adiciona revisão explícita do checklist`

### Task 3: OS queues, Carretas and operational context

**Files:**
- Modify: `src/lib/fila-os.ts`
- Modify: `src/components/operacional/FilaOS.tsx`
- Modify: `src/components/operacional/FilaCarretas.tsx`
- Modify: `src/components/operacional/DetalheOSMobile.tsx`
- Modify: `src/components/operacional/PainelSetorOperacional.tsx`
- Test: `tests/operational-redesign.test.ts`

**Interfaces:**
- Consumes: existing `etapaOS`, `filtrarFilaOS`, priority and print helpers, and `podeEditar`/`podeAprovar` values returned by the server.
- Produces: `proximaAcaoOS(status)` for consistent labels; dense web rows and mobile cards with plate, issue, state, priority and one “Ver OS” action.

- [ ] **Step 1: Write failing operational label tests**

Assert the primary label for open, in-progress, resolved and terminal states, including no action for completed/cancelled.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm.cmd test -- tests/operational-redesign.test.ts`
Expected: FAIL because `proximaAcaoOS` does not exist.

- [ ] **Step 3: Implement the label helper and redesign the queues**

Keep filtering, ordering, priority mutations and print grouping unchanged. Put labeled filters above the list, show result/selection counts, preserve same-plate print documents, and give every mobile card one explicit “Ver OS” link.

- [ ] **Step 4: Clarify OS detail and responsibility**

Show current step, functional owner and next action from real state. Keep evidence inputs, mutation payloads and `podeEditar` gating unchanged.

- [ ] **Step 5: Run queue, print, scope and mobile suites**

Run: `npm.cmd test -- tests/operational-redesign.test.ts tests/mobile-gestores.test.ts tests/carretas-impressao.test.ts tests/entrada-dispositivo.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

Commit message: `style: organiza filas e tratativa operacional`

### Task 4: Acceptance, visual evidence and local handoff

**Files:**
- Create: `docs/evidencias/redesenho-2026-12-03/README.md`
- Create: `docs/evidencias/redesenho-2026-12-03/*.png` (local browser captures where the isolated fixture can render)
- Modify: `docs/PWA_OFFLINE_TESTE_LOCAL.md` only if an observed command changed.

**Interfaces:**
- Consumes: the completed branch, fictional fixtures and local-only environment variables.
- Produces: commands, results, screenshots, limitations, commit list and explicit confirmation of no push/deploy/production writes.

- [ ] **Step 1: Run the full automated suite, lint, build and diff checks**

Run: `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check`.
Expected: 0 test/build/diff failures; baseline lint warnings may remain documented if untouched.

- [ ] **Step 2: Run isolated browser checks**

Exercise keyboard focus and widths 360, 390, 768 and 1440 against locally rendered, fictional fixtures. Capture inspection, OS/Carretas, history and administration where available without production credentials.

- [ ] **Step 3: Record safety and preservation evidence**

List the exact P4, photo, offline, permissions and idempotency tests. Record that physical camera/iPhone/Android and production-backed flows were not executed.

- [ ] **Step 4: Commit evidence**

Commit message: `docs: registra evidências locais do redesenho`

- [ ] **Step 5: Perform a whole-branch review and fix Critical/Important findings with RED→GREEN tests**

Review the diff against the external plan and its minimum scenarios. Defer polish-only findings explicitly.

