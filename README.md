# Business Runner — Public Launch Version (v1)

**From Vanguard Coherent Productions**

A standalone web app anyone in the world can open, sign up to, and use — no Muse account needed. A business owner creates a business, gets a public storefront page, takes orders and bookings from customers, and pays a monthly subscription via PayPal.

This is the public replacement for the Muse-only Business Runner app (which could not be shared or exported). It is rebuilt from scratch as deployable code.

## What v1 does

- **Public landing page** — what Business Runner does, pricing Starter $10 / Growth $20 / Pro $40 / Enterprise $100 per month.
- **Auth** — sign up / log in with email + password (hashed with bcrypt, sessions). Log out. Google sign-in is *not* in v1 (follow-up).
- **Owner dashboard** — create a business (cafe / salon / guesthouse / shop), add/edit menu items with prices, see orders and bookings, change order/booking status, see sales total.
- **Public storefront per business at `/b/<slug>` — NO login required for customers.** View the menu, add to cart, place an order (name + phone), make a booking (date / time / party size). This is the key fix vs the Muse version.
- **Payments** — owner pastes PayPal subscription links per tier in Settings and enables PayPal; the storefront then shows a "Subscribe with PayPal" button per tier. Manual payments (cash / mobile money / bank transfer) can be recorded with a paid-until date. No card details are ever taken in this app.
- **WhatsApp** — per-business settings for Phone Number ID + permanent token (WhatsApp Business Cloud API). When connected, order/booking confirmations and status updates are sent directly via the Cloud API and logged. When *not* connected, the app honestly says "WhatsApp not connected" and falls back to a `wa.me` prefilled link. It never pretends a message sent.
- **Free built-in AI** — answers customer questions from the business's *real* menu, hours and prices only, labelled "Business Runner AI — free, built-in". No paid API, no key.
- **Seed data** — Daily Grind Cafe + Kitchen (12 items, hours Mon–Fri 7am–4pm, Sat 8:30am–1pm) and Glow Studio salon, plus the test order (P134) and test booking (2026-12-12, 10:30, 2 people) from the Muse app. Demo owner login: `demo@vanguardcoherent.com` / `demo1234` — **change the password or delete this demo account before launch.**

## Run locally

```bash
cd business-runner-public
npm install
npm start
```

Then open http://localhost:3000

- Landing page: `/`
- Demo storefront: `/b/daily-grind` (no login needed)
- Log in as the demo owner, or create your own account, to see the dashboard.

## Deploy (primary recommendation: Render)

Render is recommended for v1 because it runs a Node server + a persistent disk for the SQLite file on one free tier, with no build step.

1. Push this folder to a GitHub repo (private is fine).
2. On [render.com](https://render.com): New → Web Service → connect the repo.
3. Settings: Build Command `npm install`, Start Command `npm start`, Environment `Node`.
4. Add a **Persistent Disk** (1 GB, mount path `/data`) and set env var `DB_PATH=/data/business-runner.db` so orders/businesses survive restarts. (Without a disk, Render's free tier wipes the database on redeploy/restart.)
5. Set env var `SESSION_SECRET` to a long random string.
6. Deploy. You get a public URL like `https://business-runner.onrender.com`.
7. Add your domain (see below) in Render → Settings → Custom Domain, then add the CNAME record at your domain registrar.

**Alternatives:** Railway (similar, persistent volume needed for SQLite) or a VPS (e.g. Hetzner/DigitalOcean ~$5/mo, run with `pm2` or systemd, SQLite file on disk, Nginx + HTTPS via Let's Encrypt). Vercel is *not* recommended for v1 — it is serverless and has no persistent SQLite file, so this app's database would not survive there.

## Domain

1. Buy a domain at a registrar (e.g. Namecheap / Cloudflare Registrar), ~$10–15/year for a `.com`.
2. In Render (or your host), add it as a custom domain and copy the CNAME target it gives you.
3. At the registrar, add that CNAME record for `www` and the root as instructed. HTTPS is issued automatically by Render.
4. Suggested names to check (not bought yet): `businessrunner.app`, `businessrunner.co`, `runmybusiness.co` — pick one and check availability before buying.

## What the owner needs to provide next

- **Domain name choice** — pick and buy it (see above).
- **PayPal subscription links** — in PayPal Business: Sales → Subscriptions → Create Plan, one plan per tier (Starter $10/mo, Growth $20/mo, Pro $40/mo, Enterprise $100/mo, USD, monthly, turned on). Copy each plan's subscribe link and paste it in the app under the business → Payments → PayPal settings. Do NOT put PayPal client IDs or secrets anywhere in this app.
- **WhatsApp Phone Number ID + permanent token** (optional, per business) — from Meta Business → WhatsApp Manager → API Setup. Paste in the business → WhatsApp settings, then tap Test WhatsApp to send a test to your own number.
- **A hosting account** (Render free tier to start) and a GitHub account to push the code to.

## What is NOT yet done (follow-ups, honestly listed)

- **Real PayPal webhook verification** — v1 links out to PayPal subscribe pages; it does not yet receive PayPal webhooks to auto-mark a business paid / suspend it when a subscription lapses. That needs a PayPal webhook endpoint + signature verification.
- **Google sign-in** — email + password only in v1.
- **Direct WhatsApp delivery with a real token** — the Cloud API code path is built and logged, but no real token has been connected, so an actual Meta delivery has not been tested end-to-end.
- **Push notifications, installable PWA, loyalty/coupons, delivery tracking, multi-location Enterprise dashboard, invoices, staff roles, reports** — all were in the Muse app's scope; none are in this v1. Add them one at a time after launch, in the order customers ask for them.
- **Token encryption at rest** — WhatsApp tokens are stored in SQLite server-side and never sent to the browser, but they are not encrypted in the database yet. Add encryption (e.g. AES with an env key) before storing many businesses' tokens.
- **Rate limiting / CSRF / email verification / password reset** — not in v1. Add before opening sign-ups widely.

## Security basics in v1

- Passwords hashed with bcrypt; sessions are HTTP-only cookies.
- Every owner-only API checks the logged-in user owns that business; other owners get 403.
- WhatsApp tokens and PayPal settings are stored server-side only; the token is never returned to the browser (the settings API returns only `has_token: true/false`).
- Public storefront APIs expose only the business name, menu, hours, location and WhatsApp number — never owner emails, tokens, orders, bookings or customers.
