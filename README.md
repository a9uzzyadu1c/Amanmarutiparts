# Maruti Auto Parts

An owner-managed auto-parts storefront for Maruti Auto Parts. Visitors can browse listings and send questions. Only the signed-in owner can change inventory. Prices use INR. Orders are placed by phone or WhatsApp and collected at the shop; home delivery is unavailable.

## Run locally

Install Node.js 20 or newer. In PowerShell, open this folder and set owner credentials for this terminal session:

```powershell
$env:Admin_EMAIL = "owner@example.com"
$env:Admin_PASSWORD = "use-a-unique-password-at-least-12-characters"
$env:CLOUDINARY_CLOUD_NAME = "your-cloud-name"
$env:CLOUDINARY_API_KEY = "your-api-key"
$env:CLOUDINARY_API_SECRET = "your-api-secret"
npm.cmd start
```

Then open `http://localhost:3000`. The app exits on startup if the owner email or a 12+ character password is missing. For Render, add these exact environment variables in the dashboard. Keep the Cloudinary API secret and admin password private; never commit real credentials.

## Owner tasks

Open **Owner portal** in the footer or visit `/admin.html`. Sign in with the configured owner credentials to add parts and upload up to 6 JPG, PNG, or WebP photos (2 MB each) directly to Cloudinary; add part descriptions; update, remove, and feature inventory; adjust stock; and review or archive customer questions. Changes are stored in `data/products.json` and questions in `data/inquiries.json`. Those files are ignored by Git.

The starter inventory is sample content in INR. Edit or remove it from the owner portal before launch, and check each item's fitment, price, condition, and stock. Customer questions are saved on the server; the owner can reply by email from the portal.

## Security and deployment notes

- No public listing or seller-registration endpoint exists. Product-write routes require the owner session and a per-session CSRF token.
- Passwords are never stored in the data folder. The configured password is scrypt-hashed at startup; login requests are rate-limited. Sessions use an HTTP-only, SameSite cookie and are memory-only, so signing out or restarting the server clears them.
- Cloudinary signed uploads require `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. The server signs a fixed folder and timestamp only; the API secret is never sent to the browser. The product record stores Cloudinary’s secure image URL. On Render Free, product and inquiry JSON files still use the service filesystem, which Render documents as ephemeral; use persistent storage or a database before relying on inventory across restarts or deploys.
- Run the production site behind a hosting provider or reverse proxy that enforces HTTPS and set `NODE_ENV=production` so session cookies require `Secure`. Keep the owner password in the host's secret manager, not in source control.
- The included JSON files are suitable for a small single-server shop. Use a managed database, automated backups, privacy/retention rules for customer questions, and monitoring before handling larger or business-critical traffic.
- This starter does not take payments or confirm orders. Add a payment provider, shipping/tax rules, returns policy, and order workflow before advertising online checkout.

## Files

- `index.html`, `parts.html`, `product.html`, `about.html`, `contact.html`: public pages
- `admin.html`: owner inventory and inquiry portal
- `styles.css`, `app.js`, `admin.js`: front-end styling and behavior
- `server.js`: Node server, authentication, API, validation, and storage
- `data/`: runtime inventory and customer inquiry data

