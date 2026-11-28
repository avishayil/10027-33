# V1.0 backlog (finite)

The governing backlog MH-01…MH-15, re-validated against `main` at `14f4f48`; updated after Milestones B–E. "Resolved" only with the proving test.
Each open item names the milestone step that closes it (plan: milestones A–E). Supersedes `IMPLEMENTATION-PLAN.md`
and `IMPLEMENTATION-PLAN-ITERATION-9.md` (kept as history).

| ID | Pri. | Requirement (short) | Status | Evidence today | Remaining → step |
|---|---|---|---|---|---|
| MH-01 | P0 | One immutable contract snapshot and bilateral events; 2.25 simulation vs official share vs inventory; residual explicitly accounted | resolved | snapshot v1 — `tests/kernel/events.test.ts`; consideration claims (`consideration.test.ts`); official share and the 2.25 convention shown side by side with the difference (AllocationTable, land field hint) | — |
| MH-02 | P0 | Joint search uses each candidate's route delta, slots and funding; a lower-owner-value route can be jointly viable | resolved | pairs per (contract, route), funding variants, route margin = `developerLot.margin` (J1, J5) | — |
| MH-03 | P0 | No pool cash without a sold asset or funded buy-out; maturity and taxes on the actual settlement; else residual or conditional | resolved | `poolAllocation`, `balancing_pool.soldFraction`, G1 (`collective.test.ts`); single-owner S02P carries `FRACTION_SETTLEMENT` (pool needs other owners) | — |
| MH-04 | P0 | Tax-loan maturity: cash → capped conditional refinance → overdue gap; project-draw reporting; delivery debt and interest cut-off | resolved | `taxLoanMaturity.test.ts`; F1/F2; F-h with cash repayment and zero refinance (`tests/validation/sharedFixtures.test.ts`) | — |
| MH-05 | P0 | One nominal basis; collateral and refinance on the same date; delivery metrics normalised; equity NPV reconciles facilities and terminal balances | resolved | `moneyBasis.test.ts`; per-facility accounts reconcile to terminal balances for every snapshot (`tests/kernel/events.test.ts`); F-i engine-derived ceiling (`sharedFixtures.test.ts`) | — |
| MH-06 | P0 | Group preview validates lot, aggregate rights, inventory, integer slots, contract conditions; no fairness/feasibility claim without reconciliation; labelled prototype | resolved | G1–G6 (`collective.test.ts`); "illustrative — limited" label with its limits | — |
| MH-07 | P0 | Contingent preview keeps contract history and permitted transitions; no free fallback, no retroactive exercise; unknown exercise terms → questions | resolved | C1–C4 (`contingent.test.ts`); the card shows protections and questions, and compares options only when an option fee is entered in the offer check | — |
| MH-08 | P0 | Invalidate stale results on every change incl. deferred render and async callbacks; validate inputs, money, rates, lot, goals, step, bounds | resolved | `AnalysisSnapshot` (`snapshot.test.ts`); fingerprints in JointSearch/GroupPlanner; print disabled while recalculating and re-enabled after (`release.mjs`); stale joint result hidden (`privacy.mjs`); validation everywhere | — |
| MH-09 | P0 | Evidence-aware eligibility; verified offers usable in scope; no price assumption in rankings; bought-rights levy kept; explicit tax scenarios | resolved | canonical statuses and the Project Pack (`tests/pack/pack.test.ts`); confirmed terms only within lot and validity date; doubled scenario price leaves the ranking unchanged; F-e (`sharedFixtures.test.ts`) | offer panel feeds scoped evidence → **C1** |
| MH-10 | P0 | Actual-offer comparison with all material missing terms and a common comparison date; print only the current snapshot | resolved | `offer.test.ts` (VAT payer, completion timing, inventory modelled); offer panel by keyboard, privacy and print media in the browser (`release.mjs`) | — |
| MH-11 | P1 | Bounded adaptive search, no conclusive no-deal claim; all five goals and outside alternatives; both parties recomputed per lever | resolved | J2–J5; five goals in the advanced view, saved goals kept (`storage.test.ts`); goal guidance for five goals × five households (`tests/optimizer/guidance.test.ts`) | — |
| MH-12 | P1 | Markup in equivalence; conditional tax funding only; cost overrides stressed; financing-inclusive headroom if claimed; disconnected sets in the reverse solver | resolved | D5, F6, F7 (`accounting10.test.ts`); exact ₪498,607 before indexation (`sharedFixtures.test.ts`) | — |
| MH-13 | P1 | Useful apartment / rental alternatives kept; no type inventory assumed; cancellation separates reserves, refunds, assets and real expenses | resolved | cancellation split (`cancellation.test.ts`); inventory routes conditional (J4); confirmed inventory in the offer makes them eligible (`offer.test.ts`) | — |
| MH-14 | Release | Professional tax, legal and appraisal review of fixtures and data; a current offer or approved benchmark for commercial reliance | prepared; sign-off open (external, blocking) | `docs/review/` packets with fixtures and questions; source refresh 2026-11-28; "not professionally validated" in the footer and the printout | signatures from the three reviewers |
| MH-15 | Release | Privacy, security, accessibility, performance, CI and documentation gates | resolved | `privacy.mjs` + `release.mjs` (keyboard, RTL, axe, print, stale print, reset, offer privacy, timings) on the deployed build; 0 audit findings; pinned actions; privacy limits documented; release notes | — |

## Owner decisions for V1.0 (2026-11-28)
1. Entitlement stays on the official share (deviation D-1, PRODUCT-SPEC §5); 2.25 shown beside it; fixtures on `C_SIM`.
2. Group planner labelled illustrative; option card becomes protections + questions (MH-06, MH-07).
3. Wizard three goals, advanced view five; no migration (deviation D-2).
4. Each milestone fast-forwarded to `main` after all checks.
