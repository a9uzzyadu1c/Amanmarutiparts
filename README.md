# Maruti Auto Parts — Cloudflare Worker

This repository root is now arranged for the Cloudflare Worker shown in the dashboard as `amanmarutiparts`. The Node/Render version is backed up separately by the owner.

## Data and photos

- Product inventory and customer enquiries remain in the existing encrypted Cloudinary raw asset.
- Product photos continue uploading to Cloudinary's `maruti-auto-parts/parts` folder.
- Keep the same `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and especially `CLOUDINARY_API_SECRET` that the Render version used. The API secret is also used to derive the key for the encrypted stock file. No data import is required.
- There is no D1 database in this setup.

## Dashboard setup — no local terminal required

1. The Worker files must be pushed to the same GitHub repository. Keep the site files in `public/` and `server.js`, `wrangler.jsonc`, and `package.json` in the repository root.
2. In Cloudflare, open **Workers & Pages → `amanmarutiparts` → Settings → Builds** and connect this GitHub repository. Set the repository root directory to `.`. Leave the build command blank and keep the default deploy command. Cloudflare's build service performs the deployment; it does not run a local server on your computer.
3. Open **Settings → Variables and Secrets** and add these as runtime variables/secrets for **Production**:
   - `ADMIN_EMAIL`
   - `ADMIN_PASSWORD`
   - `SESSION_SECRET`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
4. Mark the password, session secret, Cloudinary API key, and Cloudinary API secret as **Secret**. Use a fresh owner password (at least 12 characters) and a unique random session secret (at least 32 characters). Use the existing Cloudinary values so the encrypted stock stays readable.
5. Save and deploy the variable changes. Open the Worker URL plus `/api/health`; then open `/admin.html` and confirm the owner login and current stock. Changes from either the Render version or the Worker version use the same Cloudinary data asset.

Cloudflare Workers Builds supports Git repository deployments, and the Worker name must match the `name` in `wrangler.jsonc`. [Builds guide](https://developers.cloudflare.com/workers/ci-cd/builds/). Secrets can be set in the dashboard under **Settings → Variables and Secrets**. [Secrets guide](https://developers.cloudflare.com/workers/configuration/secrets/).

## Project files

- `server.js`: Cloudflare Worker API, owner login, validation, Cloudinary signed image uploads, and encrypted Cloudinary stock/enquiry storage.
- `public/`: public pages, owner portal, CSS, browser JavaScript, and logo served by the Worker.
- `wrangler.jsonc`: Worker name, entry point, and static asset configuration.
- `package.json`: Wrangler dependency used by Cloudflare's build service.
