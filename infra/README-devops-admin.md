# DevOps Setup Guide: Next.js Admin Panel Integration

This document outlines the steps required for DevOps to configure and deploy the integrated Next.js Admin Panel alongside the existing Social App on the development server (`amanah-dev`).

Since both apps are unified under the same codebase, they run on the same server port (e.g. `3002` or `3000`). Subdomain routing is handled dynamically at the application middleware level based on the HTTP `Host` header.

---

## 1. Nginx Routing Configuration

DevOps needs to configure Nginx to route both the root domain (`amanah-dev.duckdns.org`) and the admin subdomain (`admin.amanah-dev.duckdns.org`) to the Next.js process.

Update the Nginx block at `/etc/nginx/sites-available/amanah-dev`:

```nginx
server {
    listen 80;
    # 1. Add the admin subdomain to server_name
    server_name amanah-dev.duckdns.org admin.amanah-dev.duckdns.org;

    location / {
        proxy_pass http://localhost:3002; # Or the port Next.js is running on
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';

        # 2. CRITICAL: Ensure the Host header is forwarded to Next.js
        # This is how the Next.js middleware detects which app to serve.
        proxy_set_header Host $host;

        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Verify and restart Nginx:

```bash
sudo nginx -t
sudo systemctl restart nginx
```

---

## 2. SSL Certificate Update (Certbot)

Request SSL certificates for both domains using Certbot.

```bash
# Expand the existing certificate to include the admin subdomain
sudo certbot --nginx --expand -d amanah-dev.duckdns.org,admin.amanah-dev.duckdns.org
```

---

## 3. Environment Variables (.env.local)

Add the JWT secret environment variable on the server configuration (`/var/www/amanah-dev/amanah/.env.local`).

- **`JWT_SECRET`**: Used by jose/speakeasy for session JWT generation and MFA verification. Needs to be a cryptographically secure hex string at least 32 characters long.
- **`TEST_MFA_SECRET`** (optional, staging/QA only): When set (e.g. `123456`), that value is accepted as a temporary admin MFA bypass. Unset it when testing is finished.

To generate a secure key:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Add to `.env.local`:

```env
JWT_SECRET=your_generated_secret_key_here
```

---

## 4. Database Migrations

During deploy, `update.sh` automatically runs:

```bash
npm run prisma:deploy
```

Admin-related tables are covered by Prisma migrations. No manual SQL is required for ordinary deploy.

---

## 4b. Video modesty blur (server)

PM2 `update.sh` / `deploy.sh` also run `services/moderation/setup_env.sh` → **`.venv-yolo`**.

| Piece | Role |
|-------|------|
| `.venv-moderation` + `amanah-moderation-service` | Text moderation (Najaf) |
| `.venv-yolo` + `public/models/*.onnx` | Permanent video privacy blur before transcode |

Ensure `public/models/yolo11n/model.onnx` is present on the server. Optional: `MODESTY_SERVER_BLUR=0` to disable. Full notes: `docs/AI_MODERATION_MODELS_GUIDE.md` Part 4.

### Admin identity model (important)

Live admin login and session auth use the shared **`User`** table, not the legacy **`AdminUser`** table:

| Use for live admin panel | Do not use for live login |
|--------------------------|---------------------------|
| `User` with non-null `adminRole` (e.g. `SUPER_ADMIN`) | Prisma `AdminUser` / `AdminUserSession` |
| `User.password`, `User.mfaSecret`, `User.isMfaEnabled` | `src/lib/admin-db.ts` helpers that write `AdminUser` |
| Cookie session: `amanah_admin_session` → `AdminSession` (FK to `User.id`) | `scripts/create-admin-user.ts` / `scripts/seedAdminUser.mjs` (wrong table or incomplete) |

Seeding the wrong table will create a row that the login UI never sees.

---

## 5. Seed the Super Admin Account (One-Time Execution)

Once the migration is deployed, seed the default Admin Panel credentials into **`User`**:

```bash
npm run seed:admin
# equivalent: node src/lib/seed-admin.js
```

**Do not** run `scripts/seed-admin.ts` — that seeds shorts/content demo data, not an admin.

Requires `DATABASE_URL` in `.env` / `.env.local` (the script loads dotenv).

- **Default Admin Credentials Created**:
  - **Email**: `superadmin@platform.com`
  - **Username**: `superadmin`
  - **Password**: `Admin@123456`
  - **Role**: `SUPER_ADMIN` on `User.adminRole`
  - **MFA**: Seeded with MFA enabled.
    - **Local (`NODE_ENV=development`)**: TOTP code `123456` is accepted as a bypass.
    - **Staging / temporary QA on a prod-like host**: set `TEST_MFA_SECRET=123456` (or another test code) in the environment; enter that same value at the MFA step. **Unset `TEST_MFA_SECRET` when done.** Do not set `NODE_ENV=development` on production just to get a bypass.
    - **Real production**: leave `TEST_MFA_SECRET` unset and use a real authenticator TOTP.
