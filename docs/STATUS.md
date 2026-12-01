# Kayyal (كيّال) — Status

> Canonical state file. Product: `PRD.md`. Contracts win over code (see
> `README.md` hierarchy). Dated reports are evidence, not live state.

## 2026-12-01 — Stream A merged + shared e2e harness (PRs #32, #37)

- PR #32 merged as `234e0a4`: plain-Arabic onboarding (`/start` checklist, per-page `PageGuide`, setup banner), home-screen `InstallHint`, 44px mobile tap targets, and the calm-screen mobile pass. The 2026-11-29 and 2026-11-27 entries below describe that work while it was still a Draft PR.
- PR #37 merged as `f8e0fad`: the port/build/start/readiness/teardown code that was duplicated across the three browser journeys now lives in `tests/e2e/server-harness.ts` (net -62 lines, no behavior change).
- CI on the PR #37 head ([run 46676389661](https://github.com/mohamedmasoud3030-tech/kiyyal/actions/runs/46676389661)): `verify` green (350 tests, 32 files), `browser-e2e` green (22 passed, 1 worker).
- Merge-as-you-go now covers this repository per the 2026-12-01 owner directive, including the Vercel deploy-on-merge behavior. Field-user and financial production readiness remain unclaimed.

## 2026-11-29 — Home-screen install hint + mobile tap targets (stream A branch)

On Draft PR #32 (`feat/plain-arabic-first-run-mobile`, not merged):

- New dismissible home-screen install hint on `/today` (`InstallHint`): Android/Chrome fires the native prompt, iOS Safari shows the two manual steps; remembered after dismissal, hidden when already installed. Copy lives in `ar.ts` (`installHint`).
- Phone-width tap-target fix: `.page-header__back` and inline `main a.ui-link` now reach 44px at ≤37.499rem (measured 27px/24px before, 44px after on a real instance).
- Verified locally: `tests/ui/install-hint.test.tsx` (6 cases) + full `tests/ui` green, typecheck + decimal guard clean, production build green, 390×844 real-instance screenshots.

## 2026-11-27 — Plain-Arabic onboarding slice (branch `feat/plain-arabic-first-run-mobile`)

- Owner-facing onboarding per the 2026-11-27 owner directive (Telegram): a guided first-run flow and one-line plain-Egyptian-Arabic explanations per page, without removing any feature, plus mobile-first installable-PWA verification.
- Added `/start`: a 3-step setup checklist (materials → parties → first purchase) with live read-only status via `useSetupStatus` (GET materials/parties/transactions only — no mutations). Owner-only; operators get a redirect explanation. A banner on `/today` links to it while setup is incomplete (owner role only).
- Added `PageGuide`: one dismissible plain-language line per route (copy in `src/ui/copy/ar.ts` under `guides`), rendered by `AppShell`; dismissal persisted per route in localStorage.
- Mobile PWA: explicit `viewport` (device-width, initial-scale 1, viewport-fit=cover) and `appleWebApp` metadata in the root layout. Manifest, service worker, icons, safe-area padding and >=44px mobile nav targets predate this slice; `tests/e2e/mobile-first-run-journey.spec.ts` adds mobile-viewport (390x844) coverage against real PostgreSQL + `next start`. Local sandbox runs were resource-killed mid-boot, so its first green run is expected from CI.
- Component coverage: `tests/ui/plain-arabic-onboarding.test.tsx` (9 cases: guide mapping/dismissal/shell integration, banner visibility, step states, completion, operator gating, error fallback).
- No merge, no deploy, no contract/ADR behavior change; money/weight paths untouched.

## 2026-11-27 — Mobile calm-screen pass (same branch, owner directive 24322041)

- Mobile-only (<=37.5rem) visual pass in the sheep-records spirit the owner asked all apps to follow: one primary action full-width on /today with three quiet companions, bigger calm KPI numbers, larger entry-form fields (3.5rem) and labels, rounded 1.25rem cards, bigger sticky primary save button, /start steps and guide banner aligned. CSS only (`src/app/workspace.css`); no feature removed, no logic or contract change. Verified with real-instance 390x844 before/after screenshots on the operator journey; `npm run lint` clean, tests/ui 105/105, production build green.

## 2026-11-04 — Architectural review integration (snapshot with corrections)

- [مراجعة المعمارية](reviews/2026-11-04-architecture-review.md) is a **historical, read-only snapshot** of `main@1b3186d`, not a current PR/production-status claim. Its 14 follow-up tasks and proposed ADR decisions are **not automatically authorized** by integrating the report.
- **Financial correction:** `tests/services/posting.test.ts` already tested `pending_day_close_blocker` before the review. No current erroneous cash close was proven. What was missing was a real SQL-to-domain parity assertion; this was added and tested in merged [PR #29](https://github.com/mohamedmasoud3030-tech/kiyyal/pull/29) at `6257593f0bed79ee290b6ad27353329dd2a6cc04`.
- [PR #27](https://github.com/mohamedmasoud3030-tech/kiyyal/pull/27) (UI skill path fix) was merged as `bf7466d510196a4b91e33238972c4fa23efdf418`. [PR #26](https://github.com/mohamedmasoud3030-tech/kiyyal/pull/26) (deep cleanup/E2E gate) was merged as `9ec860a192c1f8473547b62dc1c13fda3927fc08`. Their previous Draft/OPEN references in dated notes below are **historical**.
- GitHub CI on each PR head was successful when inspected; staging remains **not verified** and no field-user or financial production release is claimed. Check the new `main` head's own Actions results before declaring repository integration verified.

## PR #26 — CI isolation follow-up (2026-11-02; historical; merged 2026-11-04)

- The canonical GitHub repository is `kiyyal`. PR [#26](https://github.com/mohamedmasoud3030-tech/kiyyal/pull/26) was **OPEN / DRAFT** at the time, based on `main@1b3186defe699d5eedb1432add70781452b66ed7`; no merge, production deploy or hosted-data mutation was performed in this review.
- The Nov 1 browser failures were traced to competing Playwright worker processes sharing `/tmp/kayyal-pg-55433` and the `.next` output: both prior GitHub runs showed PostgreSQL `initdb` directory conflicts in `operator-journey`.
- Added a configuration regression test and constrained Playwright to **1 worker**, without retries or skipping any E2E cases. Corrected `AGENTS.md` repository/toolchain references.
- [GitHub CI 41426833894](https://github.com/mohamedmasoud3030-tech/kiyyal/actions/runs/41426833894) at `f2ad9d695827b228cbbe0d227869f75094d6716a`: `verify=success` (full Vitest **327/327**, 28 test files), `browser-e2e=success` (**21/21**, 1 worker). This is **verified CI evidence for that exact SHA**, not evidence for later commits.
- `staging-gate=skipped` on the PR, and GitHub branch rules / Vercel production safety settings were not modified or asserted verified. PR was Draft at this checkpoint; it was subsequently merged as documented above. Staging and production readiness remain separate.
- Detailed [Nov 2 evidence addendum](2026-11-01-deep-repository-cleanup-report.md) preserves the original failed baseline/CI history separately.

## Current checkpoint — 2026-11-01

- GitHub's canonical repository name is now `kiyyal` (the former
  `bug-free-garbanzo` slug redirects). PR #22 merged the release candidate
  `release/kayyal-stage1-offline-candidate-2026-11-01` (candidate head
  `c4c8b9d`, squash merge `4acb084c8822`) into `main` on 2026-11-01. The
  source integration branch was `integration/kayyal-unified` at `ca527d72342f`.
- The shipped candidate contains the Stage 1 Arabic RTL web slice, the
  ADR-0016 offline drafts/outbox work, the Round-3 session/offline hardening,
  the Next.js security patch to `16.4.3`, and the dependency security refresh
  to `zod 4.6.7` plus patched transitive packages.
- The local `release-readiness` skill is synchronized byte-for-byte from
  `command-center-` commit `07017ed028b7b9e9090c177a350fb0e8a499e871`
  (source blob `71641b6fc7f517012e7f451ed3ce45d84da268f5`; SHA-256
  `6b8d585a0c5491a89a64fccba66214452ed2c9c26ff1e18f386086671e60b427`).
- The preceding candidate head `00679c1` had successful GitHub `verify` and
  Vercel preview checks. The performance head `933f1b6`, dependency-security
  head `b9eb135`, and final Node 22 candidate head `c4c8b9d` all passed fresh
  GitHub `verify`; Vercel Preview Comments also succeeded. On the shipped
  tree, `typecheck`, `guard:decimal`, production build, and full Vitest
  **322/322** pass; the real browser suite passed **21/21** under Node 22.
  A strict local run was **not called green** because the 2 GB sandbox's
  combined UI/HTTP run OOM-killed a Next server. The existing strict PASS at
  `b584477445c5` is earlier evidence only.
- Performance checkpoint (local production `next start` with a browser/API
  fixture, not a production-latency claim): the `/today` initial load dropped
  from **41 requests / 18 RSC prefetches / 5 API calls** to **23 requests / 0
  RSC prefetches / 4 API calls**. A client navigation sample dropped from
  **7 requests / 5 API calls** to **5 requests / 3 API calls**. The patch
  disables automatic prefetch storms for dynamic routes, reuses only the
  already verified shell while a fresh session probe runs, skips parked-work
  revalidation when no parked operation exists, and refreshes reference data
  at most once per five minutes per scope.
- `npm audit` on the shipped tree reports **0 vulnerabilities** after the
  explicit Zod 4 and transitive dependency refresh. The release runtime and
  both CI jobs target Node 22, matching the Supabase 2.116 engine requirement;
  local Node 22 validation passed.
- GitHub `verify` on `main` at `4acb084c8822` passed. The main-branch
  `staging-gate` failed closed because `STAGING_MIGRATOR_URL` and
  `STAGING_RUNTIME_URL` are not configured (run `41295798270`, job
  `124817105273`); this is a missing owner-controlled staging credential, not
  a product-test failure. No secret was invented or added.
- Vercel production deployment `dpl_2jj9Hw4LTePhjZdgFxCXjMWVfT18` built
  `main@4acb084c8822`, reached **READY/PROMOTED**, and serves the production
  aliases `kayyal-psi.vercel.app` and `kayyal-ahmedmasoud050-9337.vercel.app`.
  Read-only smoke checks returned `/login` **200**, `/` **307 → /login**,
  `/today` **307 → /login**, and `/api/session` **401** with the expected
  unauthenticated contract.
- The candidate has no migration diff from `main`; all 18 repository
  migrations are covered by local zero-to-schema tests. No hosted Supabase
  migration or hosted-data mutation was performed. The connected Supabase
  account exposes only the unrelated `nilesys-demo` project, so there was no
  authorized Kayyal project ref to target safely. A real staging journey
  remains pending until the owner supplies the two staging URLs.

## PR #19 — historical independent verification (2026-10-31)

The original branch `feat/offline-drafts-queue` remains a Draft and is not the
release candidate. Its independent report is retained as dated evidence in
[2026-10-31-pr19-independent-verification.md](2026-10-31-pr19-independent-verification.md);
it must not be used as the current verdict for the later integration branch.

## Product

Scrap-yard (recycling warehouse) operations system for Egypt: weighing,
buying/selling, regrade allocation, cash reconciliation, audit-immutable
history — the finance source asset behind the Nile engines.

## Verified state (Stage 0 evidence, 2026-08-20, in Git history)

- 127/127 tests passing; 5 migrations rebuild from an empty database on
  every run; 17 application tables; real PostgreSQL 18.4 + PGlite suites.
- Gate verdict at Stage 0: 3 of 4 gates PASS; gate 3 (owner credentials)
  was BLOCKED on the owner at that date.

## Portfolio position

Source asset behind the Nile engines, with Stage 1 resumed under the owner-approved
Kayyal scope. The current integration candidate remains review-only until its
checks are fresh and it is merged through a PR. Any further work starts from
`PRD.md` + `PROJECT_RULES.md` and the contract set, not from a stale report.

---

## قرار المالك — استئناف رسمي (2026-10-21 · مركز القيادة)

قرر المالك **استئناف** هذا المشروع (وليس تجميده). وقد نُفذت الخطوات التأسيسية التالية:

1. فُتحت Stage 1 ودُمجت واجهة المشغل العربية RTL في PR #2 بتاريخ 2026-10-23.
2. أضيف GitHub Actions CI، وبوابة محلية صارمة في `ci/local-gate.mjs`.
3. أُعيدت تسمية المستودع إلى `kiyyal`، مع بقاء slug القديم يعيد التوجيه.
4. المرشح الحالي للتكامل هو `integration/kayyal-unified`; لا يُعد مدموجًا أو منشورًا حتى يمر عبر PR مستقل إلى `main`.

> مصدر هذا القرار: مستودع `command-center-` (جلسة إدارة المحفظة 2026-10-21). يُكمل حملة «canonical documentation set» المدموجة في 2026-10-22 ولا يعارضها.

---

## 🛰️ مراجع الموجات الإدارية — مزامنة مركز القيادة (2026-10-23)

آخر ثلاث موجات إدارية اكتملت على هذا المستودع بدمج موثق — هذا القسم هو الصفحة الأخيرة من رحلة «خطة ← تسليم»:

| الموجة | PR | مرجع الدمج | التاريخ | الأثر |
|---|---|---|---|---|
| توحيد المستندات القانونية | #3 | `f3bdb06` | 2026-10-22 | الحد الأدنى القانوني: STATUS حي + فهرس قرارات |
| ربط مركز القيادة | #4 | `5a2f396` | 2026-10-23 | 🎯 توثيق قرار الاستئناف المعتمد + تجهيز الوكيل |
| مزامنة المهارات | #5 | `87f9e6c` | 2026-10-23 | 10 مهارات مرجعية بعد المزامنة |

> **المرجع الأم للمحفظة:** مركز القيادة [`command-center-`](https://github.com/mohamedmasoud3030-tech/command-center-) — سجل الجلسات النشطة والـ PRs المفتوحة وقرارات المالك يعيش هناك. هذا القسم يحدّثه مدير المحفظة مع كل موجة ولا يُعدّل يدوياً.

---

## 🚀 تفعيل المرحلة الأولى — دمج PR #2 (2026-10-23)

بعد **المراجعة الأمنية الرسمية** (الحكم: «آمن بالتصميم» — تقرير مركز القيادة `reports/2026-10-23-garbanzo-pr2-security-review.md`) وبكلمة المالك «ادمجه»:
- **دُمجت واجهة التشغيل العربية RTL كاملة** (Next.js) + **13 ترحيلة صلاحيات وحماية مالية** (0006–0018) + ملف CI حقيقي مفعّل.
- **قرار التشغيل المعتمد:** مستخدم واحد = المالك بكل الصلاحيات؛ مسارات «المشغل» مبنية وجاهزة للمستقبل دون إلزام باستخدامها.
- أُعيد تأسيس الفرع على main الحالية كنسخة موحدة باعتماد المالك — تاريخ الـ 10 commits الأصلي محفوظ عند الرأس `1343ffc` في صفحة PR #2.
- **التالي للجاهزية الكاملة:** وصل مشروع Supabase خاص ← تطبيق الترحيلات 0001–0018 ← نشر Vercel ← تجربة يوم-1 ببيانات حقيقية ← (معلق سلفاً) حسم بيع/تفعيل داخلي لا ينطبق هنا — التشغيل داخلي محسوم.
