# Release notes

## 1.0.0-rc.14 (2026-11-29) — fewer questions, only the numbers

**For owners**
- **One step less.** The "תנאים" step is gone. The questions assume the usual terms (a gross deal, the default
  combination % and developer profit). You can change them only in the advanced view.
- **What you paid for the land is now asked on the first step**, next to how much land you have. The tax step keeps only
  "will it be your only home?".
- **Own money vs. mortgage, said plainly.** Your own money (הון עצמי) pays the taxes (betterment levy, capital-gains
  tax, VAT, purchase tax), which come before there is an apartment. A mortgage pays only for the building. The
  "what your own money unlocks" ladder was removed.
- **One checkbox at the end.** "I understand this is an estimate" and "save my answers in this browser" are now one
  box on the summary, and you need to tick it to see the results.
- **Calmer results.** Each option shows only the numbers: what you end up with, the money from you, the risk and the
  money timeline. The breakdowns (give vs. get, how it works, where the money goes, where the rights go, why a loan)
  are in the advanced view.
- **"Other ways to get the same apartment" was removed** (including the construction-services ways listed there in
  rc.12).
- **The money timeline looks the same on every option:** across on wide screens, down on phones and tablets.
- **One money timeline, with every payment in it.** "על מה הכסף יוצא" is gone. Each step of the timeline now lists
  what you pay then, line by line (betterment levy, capital-gains tax, VAT on construction services, purchase tax,
  payments to the developer, the reserve), plus what you borrow and receive. A total line under it gives the same
  figures as "כסף מכיסכם": payments, less the reserve returned, plus interest to delivery, split into loan and own
  money. A loan drawn and repaid early is counted once, and interest added to the tax loan is part of the loan. The
  advanced view no longer repeats the recommended route's timeline.
- **No room counts.** Options now say "דירה קטנה" or "דירה גדולה" instead of "3 חד׳ / 5 חד׳". The real size is set
  only in the agreement with the developer.

## 1.0.0-rc.13 (2026-11-28) — credit and licence

**For owners**
- **Credit.** Every screen now ends with "נבנה על ידי אבישי בר (Avishay Bar) · © 2026 כל הזכויות שמורות", linking to
  avishay.co.il and to the code and licence. The printout and the Excel file (its read-me sheet and file properties)
  carry the same credit.
- **Licence.** The project is no longer MIT. All rights are reserved to Avishay Bar: viewing the code and using the
  site for personal purposes is allowed; copying, changing, publishing or commercial use needs written permission,
  and any permitted use must credit "אבישי בר — avishay.co.il". See LICENSE.
- **README** rewritten: what the simulator does, screenshots, privacy, how it calculates, how to run it.

## 1.0.0-rc.12 (2026-11-28) — construction services, named clearly

**For owners**
- **Construction services ("שירותי בנייה") are easier to find.** They were already part of the results, inside the
  "combination + payment to the developer" option. That option is now called "קומבינציה + תשלום ליזם (כולל שירותי
  בנייה)". When a construction-services way gets you the same apartment, it is always listed under "other ways to
  get the same apartment", marked "שירותי בנייה", with a plain name (for example "בונים בתשלום, ומוכרים ליזם את מה
  שנשאר").

## 1.0.0-rc.11 (2026-11-28) — a live guide

**For owners**
- **A short guide shows you around** the first time: it points at each part of the questions and of the results and
  explains it in a sentence. It doesn't come back — unless you delete your saved answers, or press "איך משתמשים?"
  at the top to see it again.

## 1.0.0-rc.10 (2026-11-28) — plain language, give vs get

**For owners**
- **Simpler explanations**: the questions and results are written for someone new to real estate. Professional terms
  have a tap-to-explain (ⓘ) with a one-line meaning.
- **מה אתם נותנים — ומה אתם מקבלים**: each option shows your land and your money (own and loans) against what you get
  (apartments and money); the difference is your position at delivery. The same split of your money appears everywhere.
- Tidier cards: no duplicate tiles or empty gaps.

## 1.0.0-rc.9 (2026-11-28) — a designed Excel workbook

**For owners**
- The Excel export opens on a **dashboard**: your direction, the key figures, your options side by side and charts —
  your money (own vs loan), the position at delivery, where your rights go, and what you pay and receive at each
  stage. The other sheets are styled, the routes have data bars, and each option's cash flow has its own charts. It
  prints neatly, one page wide.

## 1.0.0-rc.8 (2026-11-28) — timeline, clearer money and risk

**For owners**
- **Updated timeline**: plan approval in about half a year, development works in about 2 years, a building permit in
  about 3 years, delivery in about 5 years.
- **Money from you, as one total**: your own money (הון עצמי) and the mortgage together, with the monthly repayment —
  the mortgage is money you bring too, over time. "כסף פנוי" is now "הון עצמי".
- **"If the plan is not approved"** now says what it means — the land stays yours; what you paid by then may not come
  back — and appears only when the amount matters.
- The tax answers read clearly in the summary ("הקרקע נרכשה בשנת 2023 ב-500,000 ₪"), and the rights per 167 m² follow
  the lot you chose.

## 1.0.0-rc.7 (2026-11-28) — why a loan is needed

**For owners**
- When a direction needs a loan for the taxes, it now shows why: the taxes due before delivery (levy, capital-gains
  tax, VAT on construction services) against your own money, and the gap. It lists every way to finance it — a tax
  loan from the developer or the bank, a loan from your bank, a loan on another property you own, or a tax deferral —
  and marks the one the calculation assumed. A mortgage on the new apartment cannot pay these taxes: it does not exist
  yet.

## 1.0.0-rc.6 (2026-11-28) — Excel export

**For owners**
- **ייצוא לאקסל**: one click saves the whole calculation as an Excel workbook — your answers, every assumption with
  its source, the formulas (rights, betterment levy, capital-gains tax on the real gain, mortgage, construction price,
  position at delivery), every route's results and the month-by-month cash flow of your top options. Change a blue
  cell and the formulas recalculate. Built on your device; nothing is sent.

## 1.0.0-rc.5 (2026-11-28) — gross deal, real-gain tax, tax questions in the wizard

**For owners**
- **Always a gross deal**: the calculation assumes you pay the betterment levy, the capital-gains tax and the VAT on
  construction services. A developer offer that takes some of them on can be checked in the advanced view.
- **Capital-gains tax on the real gain**: what you paid for the land is indexed to the consumer price index, and the
  betterment levy is deducted. When a fraction of an apartment is sold, the levy on the land you kept now counts as
  cost too.
- **A new question step — "המסים שלכם"**: will the apartment be your only home, and what did the land cost and when
  (or "don't know / inherited"). It is required; it changes the taxes.

## 1.0.0-rc.4 (2026-11-28) — visual and mobile-first

**For owners**
- **Results, one step at a time**: your direction first, then each other option, then all of them side by side.
  "All options" compares them in one table — what you get, what matters for your goal, apartments, your money,
  loans, position at delivery, when, risk, and whether it depends on an unknown price. Each option shows what you end up with (pictures of the apartments), your position at delivery, your money, loans and risk
  (with what drives it), how the deal works as steps, and a timeline of what you pay, receive and borrow when.
- **On the final screen** only one option is open at a time; the comparison chips open a card.
- **The questions are visual**: a stepper with icons; your land as rights and apartments in the lot's building; what
  your money and monthly repayment unlock, live; a preview of the leading direction for your goal; the key
  assumptions as a board with where each comes from; pictures beside the terms sliders (apartments from the
  combination, who pays each tax, the price of construction services).
- **Advanced view**: one section open at a time, with icons; the risk of approval delays or a developer failure as a
  chart; milestones on the cash-and-debt chart.
- **Works the same on a phone and a desktop**: larger text and touch targets, tables that become cards on phones,
  explanations behind a tap (not only on hover), nothing overlapping or off-screen.

**Quality**: a layout test at four screen widths across every step and section (overlap, off-screen, clipped text,
hint and tooltip placement, sizes, RTL); unit tests for the money timeline (equal to the delivery position) and every
visual helper.

## 1.0.0-rc.3 (2026-11-28) — charts library, design pass, sale to other owners, offer terms modelled

**For owners**
- **Sell to other owners in the lot**: two new routes. You can sell all your rights to other owners, or give the
  developer exactly the rights for your whole apartments and sell the rest to other owners (no fraction of an
  apartment left). The price between owners is unknown, so these show the minimum price you would need, never a
  recommendation.
- **Offer check**: who pays the VAT on construction services, when the completion payment is due, and whether the
  apartment inventory is confirmed are now part of the calculation, not just notes. Confirmed inventory makes the
  routes with a different apartment size eligible.
- Typing a decimal in a percent field (e.g. 41.5) works; it used to drop the point.
- Clearer, more polished charts and controls: larger inputs and buttons, visible focus, filled sliders, a self-hosted
  Hebrew typeface, icons instead of emoji.

**Quality**: charts on Recharts (CSP unchanged); chart cards memoised (input paint ~100 ms at 4× CPU slowdown); the
browser tests drive the offer panel with the keyboard (Tab to the fields, type a decimal, choose the VAT payer);
rights conservation covers the new destination; the developer's lot figures leave third-party sales out.

## 1.0.0-rc.2 (2026-11-28) — visual outputs, every right accounted for

**For owners**
- Every output now has a chart beside its numbers (the table stays as its accessible version):
  - **Summary:** what matters for your goal across the three options; where your rights go and where the money comes
    from on every card.
  - **Recommendation:** where your rights go, your position at delivery step by step, who pays each tax.
  - **Alternatives:** delivery position compared; each card's rights.
  - **Advanced:** rights on every row of the route table; your entitlement on both bases; cash and debt by year;
    value in each scenario; the developer's lot profit and margin against the assumed target; worth to you vs cost
    to the developer (terms to request, concessions); where each side accepts on the combination slider; the offer's
    changes (better / worse, marked with an arrow and a word); the price each price-dependent route needs vs the
    hypothetical scenario; known land values; the long-term projection as a bridge; the group's shared resources.
- **All land rights are accounted for on every route**: given to the developer in combination, sold to the developer,
  sold on the open market now or after approval, built with construction services, in a revenue share, or kept as land
  — the parts always add up to your entitlement plus any rights bought from other owners.
- The offer check never picks a route that depends on an unknown price as "the offer's route".

**Quality**: no chart library (inline SVG and HTML, CSP unchanged); charts tested in the browser for presence on every
route card, no overflow, accessibility (axe), and number formatting; rights conservation tested on fixed holdings and a
property test.

## 1.0.0-rc.1 (2026-11-28) — V1.0 release candidate

A release **candidate**: every automated V1.0 gate passes (RELEASE-CRITERIA); professional review by an appraiser, a
tax adviser and a real-estate lawyer is open and blocking for any claim of validated reliance (`docs/review/`). It
becomes 1.0.0 when the three sign-offs are recorded.

**For owners**
- The summary shows one direction and up to two other kinds of deal, what matters for your goal (value, whole
  apartments, net monthly income, cash by your deadline, or borrowing), and — when nothing fits — what blocks it.
- All five goals are available in the advanced view (the wizard keeps three); a saved goal is never replaced.
- Your entitlement is shown on the official allocation share, with the 2.25-per-167 m² convention beside it and the
  difference explained.
- **Check a real offer**: enter only what the offer says; anything missing stays unknown and becomes a question. The
  offer is compared line by line with the base terms, on the same date and basis. Nothing is saved or sent.
- **What to ask for**: one list of terms with what each is worth to you, what it costs the developer and whether the
  model finds it plausible — a modelled hurdle, never an offer.
- Contract protections and questions (approval deadline, refunds, Sale Law guarantee, financing condition, options);
  option contracts are compared only when their terms are entered.
- A concise printed report tied to the exact calculation (id, time, data and build versions), with taxes by payer,
  dependencies, questions and source dates. Printing waits for the latest calculation.
- A warning before saving answers on a shared device; "forget" removes everything the app stored.

**Model and data** (no recommendation changed — household matrix identical before and after V1.0 work)
- One contract snapshot read by both sides, with bilateral events (who pays whom; legal liability vs contractual payer)
  and financing facilities that reconcile to their terminal balances.
- A versioned, validated Project Pack with canonical evidence statuses; a confirmed offer counts only for its lot and
  validity window on the common comparison date (2026-11-28).
- Cancellation outcome split into refundable advances, taxes, non-refundable costs, rights kept and the reserve.
- Data version 2026-11-28.15, kernel `mimush-kernel/2026-11-28.1`, contract schema `blro-contract/1`, pack schema
  `blro-pack/1`.

**Quality gates**
- 614 unit/property tests; typecheck; lint; locked production build.
- Browser checks on the deployed build and base path: privacy (no requests, nothing stored from the advanced tools),
  keyboard-only wizard, RTL, axe WCAG 2 A/AA (no serious or critical violations), print, stale results, reset.
- Timings at 4× CPU slowdown: input paint ≈ 35 ms, recalculation ≈ 650 ms, joint search ≈ 1.7 s, offer check ≈ 125 ms.
- Dependencies: 0 known vulnerabilities (`npm audit`); CI actions pinned to commits; least-privilege deploy.

**Known limits**
- Not professionally validated; lender terms need an actual approval; no current developer offer or land valuation.
- The construction-survey high-rise column, Bank of Israel directive 329 and the VAT rate need a human re-check
  (`docs/review/README.md`).
- The offer check maps taxes onto three arrangement templates (a different VAT payer is flagged, not modelled) and does
  not model completion-payment timing.
- The group planner is illustrative and limited; full collective allocation is out of V1.0 scope (LandLens).
