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

Then open `http://localhost:3000`. The app exits on startup if the owner email or a 12+ character password is missing. For Render, add these exact environment variables in the dashboard. Keep all secret values private; never commit real credentials.

## Owner tasks

Visitors can add available parts to a cart, adjust quantities up to current stock, and send a WhatsApp order request to the primary number. The message includes each part, category, fitment, quantity, line price, product link, customer mobile number, estimated total, and pickup-only note. The cart is saved in that visitor's browser; the owner confirms availability and the final price in WhatsApp. No Cloudinary image URLs are included in the WhatsApp message, and no payment is taken on the website.

Open **Owner portal** in the footer or visit `/admin.html`. Sign in with the configured owner credentials to add parts and upload up to 6 JPG, PNG, or WebP photos (2 MB each) directly to Cloudinary; add descriptions; update, remove, and feature inventory; adjust stock; and review or archive customer questions. In production, products and customer questions are kept in one encrypted JSON asset in Cloudinary. Local development without Cloudinary credentials uses `data/products.json` and `data/inquiries.json`.

The starter inventory is sample content in INR. Edit or remove it from the owner portal before launch, and check each item's fitment, price, condition, and stock. Customer questions include a mobile number so the owner can call or WhatsApp back. The owner login still uses the configured email and password.

## Security and deployment notes

- No public listing or seller-registration endpoint exists. Product-write routes require the owner session and a per-session CSRF token.
- Passwords are never stored in the data folder. The configured password is scrypt-hashed at startup; login requests are rate-limited. Sessions use an HTTP-only, SameSite cookie and are memory-only, so signing out or restarting the server clears them.
- Cloudinary requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. The server signs uploads and writes; the API secret never goes to the browser. Part photos stay as Cloudinary images. The inventory and inquiries are encrypted on the server and stored together as a Cloudinary raw JSON file, so Render's temporary filesystem is not used for production changes. Keep the same Cloudinary API secret: it is also used to derive the encryption key. Changing it without first exporting/re-encrypting the data will make the saved data unreadable.
- This Cloudinary JSON-file approach uses the Cloudinary account you already configured, so it avoids setting up a separate database. It suits a small shop with one owner making occasional updates. It is not a full database: take periodic exports/backups, and move to a managed database if multiple people edit stock or the shop becomes business-critical. In production, writes are blocked if Cloudinary credentials are missing; they will not silently save to Render's temporary disk.
- Run the production site behind a hosting provider or reverse proxy that enforces HTTPS and set `NODE_ENV=production` so session cookies require `Secure`. Keep the owner password in the host's secret manager, not in source control.
- Keep a separate backup and set a retention policy for customer questions before handling business-critical traffic.
- This starter does not take payments or confirm orders. Add a payment provider, shipping/tax rules, returns policy, and order workflow before advertising online checkout.

## Files

- `index.html`, `parts.html`, `product.html`, `about.html`, `contact.html`: public pages
- `admin.html`: owner inventory and inquiry portal
- `styles.css`, `app.js`, `admin.js`: front-end styling and behavior
- `server.js`: Node server, authentication, API, validation, and storage
- `data/`: runtime inventory and customer inquiry data

