# First trial client: onboarding path

Operational guide for the first yard. It describes only screens and steps that exist in `main`. Staging and production readiness are tracked in `STATUS.md`; nothing here claims them.

## Before the visit
- Fill in [`pilot-yard-visit-checklist.md`](pilot-yard-visit-checklist.md): notebook photos, material names as the yard writes them, operations per day, scale type, network in the yard.
- A runtime environment with a database and owner sign-in must exist (see `.env.example` and `OPERATIONS_RUNBOOK.md`). Without it the app shows the service-unavailable state.

## Day 1, owner (about 10 minutes)
1. Owner signs in at `/login` with phone and password.
2. An unconfigured yard goes to `/setup`: yard name, materials with reference prices, opening cash, optional opening stock, review, start.
3. Open `/users` and create operators for the shared devices (PIN sessions). The owner can revoke a session at any time.
4. Install the app: open the site in the phone browser and use "Add to home screen" (PWA). `/today` shows a one-tap hint for this until it is dismissed.
5. While setup is incomplete, `/start` tracks the first steps (materials, parties, first purchase) in plain language.

## Day 1, operator
1. Sign in with PIN via "operator login".
2. Record a purchase (`/purchase`) and a sale (`/sale`). A save interrupted by a lost connection is held and retried with the same idempotency key.
3. Share the receipt as Arabic text (WhatsApp) from the receipt screen.

## End of day, owner
- `/cash`: count the drawer and close the day. A closed day is immutable.
- `/reports`: nine reports, CSV export from the report screen.

## What to watch in the first week
Open questions V8, V9, V13 in `PRD.md`: connectivity inside the yard, willingness to record every transaction, how often sales are left pending stock resolution.
