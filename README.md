# Audambar — 3D Plot Explorer & Admin Portal

Interactive **3D Plot Explorer** and **separate Admin Dashboard** for **Audambar — "Beyond Land A Legacy"**, Survey No. 77, Mouje Maan, Taluka Mulshi, District Pune, Maharashtra.

## Monorepo Architecture
- **`apps/explorer`** — Public mobile-first 3D Plot Explorer (React + Vite + TypeScript + React Three Fiber / Three.js + Tailwind CSS)
  - Exact **84-plot Survey No. 77** layout (`01`: `5.20 R`, `84`: `5.64 R`, `02–83`: `2.00 R` each)
  - Optimized Blender-built scene (`apps/explorer/public/models/audambar_site.glb`, ~938 KB): 18 m black main road, 6 m concrete spine road, grand Audambar entrance arch with security cabin, Shikhara temple + sacred Audambar tree, white plot border linings + red-and-white corner pegs, street lights, neighboring Maan buildings, farms & southern water body
  - **Brown soil tone** = Available · **Red** = Sold
  - **Day / Golden-Hour / Night** lighting toggle (glowing street lights & temple lantern at dusk/night)
  - Hover tooltip (desktop) + tap bottom sheet drawer (mobile) with plot size (`R`, `sq.ft`, `sq.m`), facing, WhatsApp CTA & Inquiry form
  - Camera presets (`Bird's Eye`, `Entrance`, `Spine Rd`, `Temple`), Plot # search, status filters, live availability counter
  - **Google Maps Platform** Location & Directions modal (Survey No. 77 + Temple pin)
- **`apps/admin`** — Separate mobile-first Admin Website (React + Vite + TypeScript + Tailwind CSS)
  - Single & bulk **Available / Sold** toggles (real-time sync to Public Explorer)
  - **Plot sizes strictly locked/read-only** in both UI and `firestore.rules`
  - Private admin-only fields (buyer name, buyer phone, internal price, notes) stored in `plotsPrivate/` (never readable publicly)
  - Live Inquiry Inbox & editable WhatsApp/contact phone settings
  - Firebase Email/Password Auth + allowlist enforcement (`admins/{uid}` or verified `adminEmails/{email}`)
- **`packages/shared`** — Locked Survey No. 77 geometry, coordinates, types, Firebase client, and instant local fallback store
- **`blender/`** — Source generator script (`build_audambar_scene.py`), `site_layout.json`, and `audambar_site.blend`
- **`firestore.rules` & `firebase.json`** — Hardened security rules + dual Firebase Hosting targets (`explorer` and `admin`)

## Quick Start (Local Live-Sync Demo Mode)
No API keys are required to run locally — changes made in Admin sync instantaneously with the 3D Explorer across browser tabs via `BroadcastChannel` + `localStorage`:

```bash
npm install
npm run dev:explorer   # http://localhost:5173
npm run dev:admin      # http://localhost:5174
```

## Production Setup (Firebase & Google Maps)
1. Copy `.env.example` to `apps/explorer/.env.local` and `apps/admin/.env.local`, then fill in:
   - `VITE_FIREBASE_*` keys from Firebase Console > Project Settings
   - `VITE_GOOGLE_MAPS_API_KEY` (HTTP-referrer restricted)
   - `VITE_EXPLORER_URL` and `VITE_ADMIN_URL`
2. Enable **Authentication → Email/Password** and **Cloud Firestore** in Firebase Console.
3. Allowlist your first admin account (see instructions at the top of `firestore.rules`):
   - Create doc `admins/<YOUR_AUTH_UID>` (e.g., `{ "role": "admin" }`), **or**
   - Create doc `adminEmails/<your-lowercase-email>` with a verified email account.
4. Deploy rules & both Hosting targets:
   ```bash
   npx firebase-tools deploy --only firestore:rules,hosting:explorer,hosting:admin
   ```
5. Open the Admin website, sign in, and click **Seed 84 Plots to Firestore** once under **Settings**.

## Regenerating the 3D Scene in Blender
```bash
blender --background --python blender/build_audambar_scene.py
```
