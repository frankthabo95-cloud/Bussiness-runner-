# Business Runner — Launch Plan

Plain-English checklist, in order. Nothing here has been bought, deployed or paid for yet.

## 1. Test it locally (done in this build — see README / test notes)
- [x] `npm install && npm start`, landing loads, sign-up works, business creation works
- [x] Public storefront `/b/daily-grind` loads with no login; order + booking can be placed
- [x] Owner dashboard shows the order and booking; status can be changed

## 2. Put the code somewhere safe
- Create a GitHub account (free) if you don't have one, and a new private repo called `business-runner`.
- Push this folder to it. Do **not** push `.env` or `business-runner.db` (both are in `.gitignore`).

## 3. Pick a name and buy a domain (~$10–15/year)
- Check availability for e.g. `businessrunner.app`, `businessrunner.co`, `runmybusiness.co`.
- Buy it at Namecheap or Cloudflare Registrar. Keep the registrar login safe — whoever holds it controls the domain.

## 4. Host it (Render free tier to start — $0)
- Render.com → New Web Service → connect the GitHub repo.
- Build `npm install`, Start `npm start`, Node environment.
- Add a 1 GB Persistent Disk mounted at `/data` and set `DB_PATH=/data/business-runner.db` (otherwise the free tier wipes your database on restart).
- Set `SESSION_SECRET` to a long random string.
- Deploy, check the public Render URL works, then add your custom domain in Render and add the CNAME at your registrar. HTTPS is automatic.

## 5. PayPal — make the money real
- In PayPal Business: Sales → Subscriptions → Create Plan, one plan per tier, all USD, monthly:
  - Starter $10/mo, Growth $20/mo, Pro $40/mo, Enterprise $100/mo. Turn each plan on.
- Copy each plan's subscribe link. In the live app, log in as owner → business → Payments → enable PayPal → paste the 4 links → save.
- Test it yourself: subscribe to the $10 plan with a second PayPal account, check PayPal shows the subscription, then cancel it.
- PayPal fees: roughly 2.9% + $0.30 per payment (varies by country/currency — check PayPal's fee page for Botswana/USD). That comes out of the $10/$20/$40/$100, so a $20 Growth subscription nets about $19.
- Follow-up (not in v1): PayPal webhooks to auto-mark businesses paid / suspend lapsed ones.

## 6. WhatsApp — connect it so messages send directly
- In Meta Business → WhatsApp Manager → API Setup, get a Phone Number ID and a permanent System User token for the business number.
- In the live app, business → WhatsApp settings → paste them → Test WhatsApp to your own number.
- Costs: Meta's Cloud API has no platform fee. First **1,000 service replies per business number per month are free**; after that Meta charges per delivered message by category/market. Marketing/utility templates are charged per delivered message. Keep promos consent-checked.

## 7. Delete the demo account, then invite your first real businesses
- Log in as `demo@vanguardcoherent.com` and delete/change it, or delete the seeded businesses and start clean (delete `business-runner.db` before first deploy to start empty).
- Invite 3–5 businesses you know (cafes, salons, guesthouses). Help each one set up their menu in person — that first setup is the product.
- Ask each one: what did they pay for, what broke, what would they pay $20 for? Build the next feature from their answers, not from a list.

## 8. Launch announcement
- Post the public link (your domain) on your WhatsApp status, Instagram and Facebook: "Business Runner is live — your business, online in minutes. $10/month."
- The landing page is the pitch; the storefront `/b/daily-grind` is the demo.

## Costs (honest, as of Dec 2026)

| Item | Cost |
|---|---|
| Hosting (Render free tier + 1 GB disk) | $0 to start (disk may be ~$0.25/GB/mo on paid plans; free tier limits apply — check Render's current pricing before launch) |
| Domain (.com) | ~$10–15/year |
| PayPal | ~2.9% + $0.30 per subscription payment; no monthly fee to have a Business account |
| WhatsApp Cloud API | $0 platform fee; first 1,000 service replies/number/month free, then per delivered message |
| Google sign-in, email sending, etc. | $0 at this scale (not built yet) |
| **Total to launch** | **~$10–15 for the domain, $0/month hosting to start** |

## What "the world can use it" means after this
Anyone with the link can open the landing page, create an account, build a business and get a public storefront at `yourdomain.com/b/their-slug` — no Muse, no login gate for customers. Money comes in through their customers' PayPal subscriptions, recorded per business. The more businesses sign up, the more subscriptions run.
