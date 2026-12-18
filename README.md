# SafeNg: anti "one-chance" safety app

SafeNg helps people avoid and survive "one-chance" robberies and other street crime.
One codebase runs as a **web app** (shareable link, installable to the home screen) and as
**Android / iOS apps** with full background recording.

## Features

| Feature | What it does |
|---|---|
| **Ride check** | Before entering a vehicle, photograph the car, number plate, driver and dashboard/interior. Each photo is stamped with the time and GPS location. Photos are **locked**: they can't be deleted until you start your next ride. They're also uploaded so they survive if the phone is taken. Optionally texts your contacts a link. |
| **SOS (any emergency, any time)** | Press and hold the SOS button, **or say your secret code word** during a ride or safety watch. SafeNg texts your contacts your location, a Google Maps link and the **3 nearest police stations**, then **records audio in 20-second clips** and sends each one to a live incident page your contacts can open. After it goes out, the person can tap **what's happening**: one-chance/ride, kidnapping, rape/sexual assault, domestic violence, robbery/attack or something else. It shows on the contacts' page and in admin, never delaying the alert. A ride SOS is tagged one-chance automatically. |
| **Safety watch** | For anytime situations that aren't a ride: walking home, meeting someone new, a tense night at home. Listens for the code word, and an optional **check-in timer** (30 min to 4 h) texts contacts 5 minutes after a missed check-in, with the last known location. The server keeps the timer, so it works even if the phone is taken. Checking in and ending need the code word. |
| **Gender (optional)** | Female / Male / Prefer not to say. Shown on the contacts' live page and in admin, not in SMS. Backed up with contacts. |
| **SOS contacts** | 3 contacts required, up to 5. Nigerian numbers are normalised (0803… → +234803…). |
| **Crime report** | Category, description, photos, audio, automatic location and timestamp, optional anonymity. Saved offline and resendable if there is no network. |
| **Discreet mode** | Black out the screen during an SOS while it keeps recording. Triple-tap to return. |
| **Cancel protection** | Stopping an SOS requires your code word, so an attacker can't just tap "cancel". |
| **Email verification (optional)** | Users verify their email with a 6-digit code sent to their inbox. Their name and SOS contacts are then backed up and restored on a new phone. The code word is never uploaded. Nobody has to sign in to use SOS. (Sign in with Google is also supported once configured.) |
| **Offline fallback** | If the server can't be reached, the phone's SMS app opens with the alert pre-filled. |

## Logo and colours

The Safeng logo (shield with a connected-dots S) is in [`brand/`](brand/) as SVG. Colours: mint `#3EE6B5` on navy `#0B1220`, with red `#E5322D` kept for SOS and danger. App icons, the splash screen and favicons are made from the SVGs with `brand/make-assets.js`.

## Admin dashboard

Open **`/admin`** on the server: **https://safeng.ai/admin**.

- **Overview:** active SOS alerts (auto-refreshing), today's numbers, SOS by type over 30 days
- **SOS incidents:** emergency type (filter by type), where it came from (ride, safety watch, anytime), gender, location history, audio clips, police stations, the person's contacts, notes, close false alarms
- **Crime reports:** photos and audio, status workflow (New → Reviewing → Sent to police → Closed), notes, CSV export
- **Rides:** the vehicle and driver photos users took, linked to any SOS
- **Hotspot map:** where SOS alerts and reports cluster (7/30/90/365 days)
- **App users:** total, active in the last 7 days, new today, verified email, by platform; each user's SOS alerts, rides and reports (anonymous reports are never linked)
- **Admins and Activity log:** individual accounts with roles, and a record of who did what

### Accounts and roles

| Role | Can |
|---|---|
| **Viewer** | See everything, read-only. Contacts' phone numbers are partly hidden. |
| **Responder** | Viewer + add notes, change report status, close SOS incidents, export CSV |
| **Admin** | Responder + create/manage admin accounts, view the activity log |

- **First account:** on first start, if there are no accounts, the server creates an Admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD` (10+ characters). Add everyone else from **Admins** in the dashboard.
- **New accounts:** get a one-time temporary password and must change it at first login.
- **Changing access:** changing someone's role, disabling them or resetting their password logs them out immediately. You can't change your own access, and the last active Admin can't be removed.
- **Passwords:** stored as scrypt hashes. Sessions last 12 hours, or 30 days with "Remember me" (still ended at once by a role change, disabling or password reset); 5 failed logins lock an IP or email for 15 minutes.

## Plans and payments

Three monthly plans. The SOS button is free for everyone.

| Plan | Price | Includes |
| --- | --- | --- |
| Free | ₦0 | SOS button, 3 SOS contacts, ride check, crime reports, safety watch with 30 min to 4 h check-ins, voice alert |
| Silver | ₦2,000 / month | Everything in Free, 5 and 10 minute check-ins, up to 5 SOS contacts, SOS audio kept 90 days |
| Gold | ₦5,000 / month | Everything in Silver, priority follow-up by the SafeNg team during an SOS, covers up to 3 family members |

Payment is manual for now:

1. In the app, **Settings → Plan** shows the bank details and the person's **payment code** (e.g. `SG3LQ9M4`). They pay by bank transfer with the code in the description and send the receipt.
2. An Admin opens **App users**, searches the code, and uses **Record a payment** (plan, months, amount, bank reference). Paying again for the same plan extends it; a different plan starts today. **End plan now** returns someone to Free.
3. For Gold, add family members on the payer's page by their payment codes.
4. **Payments** lists every payment with totals for this month and all time, and plans ending within 7 days. Everything is in the Activity log.

The server refuses 5 and 10 minute check-ins for users without Silver or Gold. A Silver or Gold badge appears next to a paying user's SOS so the team can prioritise Gold.

The account people pay plans into, and the plan prices, are set in **Admin → Payments**. Until an admin saves an account there, the app shows the `PAY_*` variables below if set, otherwise the GTBank donation account. Optional variables:

| Variable | Example |
| --- | --- |
| `PAY_BANK_NAME` | `GTBank` |
| `PAY_ACCOUNT_NUMBER` | `0123456789` |
| `PAY_ACCOUNT_NAME` | `Scitylana Limited` (default) |
| `PAY_WHATSAPP` | where people send receipts (default `+2347040835022`; also editable in Admin → Payments) |
| `CONTACT_EMAIL` | `info@scitylanalimited.com` (default) |

Not enforced yet: deleting Free users' SOS audio after a shorter time (all recordings are kept for now).

## Sending verification emails

Codes are 6 digits and expire after 10 minutes. Each is single-use, works only on the device that asked for it, and is burned after 5 wrong tries. A code can be resent after 60 seconds, with at most 5 per email per hour. Codes are stored only as hashes.

Choose a provider with `EMAIL_PROVIDER` and set `EMAIL_FROM` (the sender address):

| Provider | Settings | Notes |
|---|---|---|
| `console` (default) | — | Codes are only printed in the server log (Render → Logs). For testing. |
| `brevo` | `BREVO_API_KEY` | Free for 300 emails/day. Verify your sender domain in Brevo. |
| `resend` | `RESEND_API_KEY` | Free for 3,000 emails/month. Verify your domain in Resend. |
| `smtp` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Any mailbox, e.g. GoDaddy email (`smtpout.secureserver.net`, port 465). |

For good delivery (not spam), add the SPF/DKIM DNS records your provider gives you in GoDaddy → DNS.

## Turning on "Sign in with Google" (optional)

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project (e.g. *SafeNg*).
2. Open **Google Auth Platform**. Under **Branding**, set the app name *SafeNg* and a support email. Under **Audience**, choose **External**, then **Publish app**. The basic email/profile sign-in needs no Google review.
3. **Clients → Create client:**
   - **Application type:** Web application
   - **Authorized JavaScript origins:** `https://safeng.ai` and `https://www.safeng.ai` (plus `https://safeng.onrender.com`, and `http://localhost:4000` for local testing)
   - Leave redirect URIs empty.
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) and set it as `GOOGLE_CLIENT_ID` on the server (Render → Environment). No rebuild is needed; the app reads it from the server.

**Phone apps:** Google sign-in currently works on the web version. The Android and iOS apps show a note instead. Adding it there needs `@react-native-google-signin/google-signin`, Android and iOS OAuth clients, and a new app build. Put any extra client IDs in `GOOGLE_EXTRA_CLIENT_IDS` (comma-separated) so the server accepts them.

## Project layout

```
mobile/   Expo (React Native + TypeScript) app: Android, iOS and web
server/   Node/Express API: sends SMS, stores rides/recordings/reports, serves incident pages
```

## Requirements

- **Node.js 22.13 or newer** (Expo SDK 58 requirement)
- For SMS in production: a [Termii](https://termii.com) (Nigeria) or Twilio account

## Run it locally

### 1. Server

```bash
cd server
npm install
cp .env.example .env      # SMS_PROVIDER=console just prints texts to the terminal
npm run dev               # http://localhost:4000
```

### 2. App

```bash
cd mobile
npm install
cp .env.example .env      # set EXPO_PUBLIC_API_URL to your computer's LAN IP, e.g. http://192.168.1.10:4000
npm run web               # web version in the browser
```

For phones, the camera, microphone, code-word listening and background recording need a
**development build** (Expo Go doesn't include the speech recognition module):

```bash
npx expo run:android      # or: npx expo run:ios
# or build in the cloud: npx eas-cli@latest build --profile development
```

## Deploying

**Quickest: one click on Render.**

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Scitylanatech/Safety)

This deploys one service that hosts both the web app and the API (see `render.yaml`). Open the
`https://….onrender.com` address it gives you on your phone. The blueprint uses the Starter plan
(~$7/month, never sleeps) with a 1 GB disk at `/var/data` (`DATA_DIR`), so accounts, payments and
uploads survive restarts and deploys. On the free plan the site sleeps after 15 minutes idle, its data
is wiped on every restart, and safety-watch check-in alerts can't go out on time.

**Using the safeng.ai domain (GoDaddy DNS, Render hosting):**

1. Render → the safeng service → **Settings → Custom Domains**: add `safeng.ai` and `www.safeng.ai`.
2. GoDaddy → **Domain → DNS**: create the records Render shows (an `A` record for `@` pointing to
   `216.24.57.1`, and a `CNAME` for `www`). These are already in place for safeng.ai. Delete any GoDaddy "Parked" or forwarding records for
   `@` or `www`, which block them. Render turns on HTTPS by itself once they work.
3. Only once `https://safeng.ai` opens the app: Render → **Environment** → set `PUBLIC_URL` to
   `https://safeng.ai`, so SOS texts and emails link to the domain. (Setting it earlier would send
   contacts links that don't work yet.)
4. Phone app builds already point at `https://safeng.ai` (`mobile/eas.json`).

**Other hosts:**

- **Server:** any Node host (Render, Railway, Fly.io, a VPS). Set `PUBLIC_URL` to its https address
  (contacts open it from the SMS), set `SMS_PROVIDER` and its keys, and mount a persistent disk at `DATA_DIR`.
- **Web app:** `cd mobile && npm run build:web`, then host the `dist/` folder on any static host
  (Netlify, Vercel, Cloudflare Pages). It **must be served over https**: browsers block the camera,
  mic and GPS otherwise.
- **Store apps:** `npx eas-cli@latest build` and `eas submit`.

## Web vs native: what to tell users

| | Web | Native app |
|---|---|---|
| Photos, reports, SOS texts, police stations | ✅ | ✅ |
| Recording after SOS | Stops if the screen locks or you switch apps | ✅ Continues in background |
| Code word listening | Only while the page is open (best on Chrome/Android) | ✅ While the app is running |

## Before a public launch

- **Sign-up with phone OTP.** The SOS endpoint is currently open (rate-limited per IP). Add authentication so nobody can run up your SMS bill.
- **Move storage to a real database and object store.** The JSON file and local disk are fine for a pilot, not for scale. Consider S3 or Cloudinary for media and Postgres for data.
- **Data retention policy.** Decide how long recordings and photos are kept, and publish a privacy policy (NDPA 2023 compliance).
- **Partnerships.** Real phone numbers for police divisions. OpenStreetMap coverage in Nigeria is patchy, so consider curating your own list.
- **Legal review of audio recording.** Recording others in a vehicle without consent needs a legal check for your markets.
