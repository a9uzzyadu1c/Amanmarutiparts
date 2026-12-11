# Maruti Auto Parts · Cloudflare Worker copy

This is the Cloudflare version of the existing Render backend. The original project remains unchanged in the parent folder; `original-backup/` contains unchanged copies of its main files.

## Storage

- Cloudflare Worker runs the backend API and serves the copied website from `public/` on one domain.
- Cloudinary remains the source of truth for the encrypted stock/enquiry JSON file, and continues to hold part photos. The Worker uses the same Cloudinary folder and encryption key derivation as the Render server.
- To see the existing Cloudinary stock, set the same `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_API_SECRET` values used on Render. Keep the API key the same too so signed photo uploads continue working.
- No import script or D1 database is needed for this setup.

## Set it up using browser dashboards

No Windows CMD or PowerShell steps are required. The website files do need to be in a GitHub repository because Cloudflare Workers Builds deploys from the connected repository.

### 1. Put this copy in GitHub

Use GitHub Desktop and File Explorer (or the GitHub website) to add the contents of this `cloudflare-migration` folder to a folder named `cloudflare-migration` in your existing repository. Include `src/`, `public/`, `package.json`, `wrangler.jsonc`, and this README. Do not put `original-backup/` inside the deploy folder. Commit and push the copy using GitHub Desktop's buttons.

If you instead put the Cloudflare files directly at the repository root, use `.` as the root directory in Step 2.

### 2. Connect that GitHub folder to Cloudflare

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Select **Create application** → **GitHub**, authorize GitHub if asked, and select your repository.
3. Set the Worker name to `maruti-auto-parts` (it must match `name` in `wrangler.jsonc`).
4. Set **Root directory** to `cloudflare-migration` (or `.` if the files are at the repository root).
5. Leave **Build command** blank. Leave **Deploy command** at Cloudflare's default. That deploy step runs in Cloudflare's build service, not in a terminal on your laptop.
6. Select **Save and Deploy**. Cloudflare will provide the Worker website address.

Cloudflare Workers Builds supports GitHub connections and deploys when changes are pushed to the connected branch. [Workers Builds guide](https://developers.cloudflare.com/workers/ci-cd/builds/)

### 3. Add the private settings in Cloudflare

Open the new Worker → **Settings** → **Variables and Secrets**. Add each of these as a **Secret** (not a plain text variable):

- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `SESSION_SECRET`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Use the Cloudinary values from the same account as Render. Keep `CLOUDINARY_API_SECRET` unchanged; the encrypted stock file uses it to derive its encryption key. Use your owner email and a fresh password of 12+ characters. For `SESSION_SECRET`, use a unique randomly generated value from a password manager, at least 32 characters long. Save/deploy the secret changes. Cloudflare secrets are configured from the Worker dashboard's **Settings → Variables and Secrets** page. [Cloudflare dashboard secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

### 4. Check the live site

Open the Worker address followed by `/api/health`; it should return a small `ok` response. Then open `/admin.html`, sign in, and check that existing parts show. Add or edit a test part and confirm the public shop updates. Photos should upload to the existing Cloudinary account.

Once those checks work, use the Worker address (or attach a domain in Cloudflare) for customers. Keep the Render service available until the Cloudflare version is confirmed. Changes made on Cloudflare are saved to Cloudinary, so the Render version will read the same stock if you switch back.

## Files

- `src/index.js`: Worker API, owner login, Cloudinary upload signing, and encrypted Cloudinary stock/enquiry storage.
- `public/`: copy of the storefront, owner portal, CSS, browser JavaScript, and logo.
- `original-backup/`: unchanged copies of the prior Render app files.
