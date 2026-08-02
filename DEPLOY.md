# Free deploy: Neon + Railway/Render + Vercel

Deploy MRRS at **$0** for demos and school projects.

| Piece | Service | Free plan notes |
|-------|---------|-----------------|
| Postgres | [Neon](https://neon.tech) | DB may sleep when idle |
| API (NestJS) | [Railway](https://railway.app) or [Render](https://render.com) | Free/hobby limits |
| Frontend (Next.js) | [Vercel](https://vercel.com) | Hobby plan |

Push this repo to GitHub first.

---

## Railway (recommended for backend)

Yes — Railway works with this project.

### Important (monorepo)

Your repo has `backend/` + `frontend/`. Railway must **not** build from the repo root
(that is why it may show `DEPLOY.md` and fail).

In the Railway service **Settings**:

| Setting | Value |
|---------|--------|
| **Root Directory** | `/backend` |
| **Config as Code** | `/backend/railway.toml` |
| **Builder** | **Railpack** |
| Custom build command | leave empty (or use the one in `railway.toml`) |
| Start command | `npm run start:deploy` |

Then **Redeploy**.

### Fix for `npm: not found` / wrong files in build

1. Root Directory = `/backend`  
2. Builder = Railpack  
3. Do **not** use Docker unless you intentionally select the Dockerfile  
4. Do **not** set the service to build from `/` (repo root)

### Railway environment variables

| Key | Value |
|-----|--------|
| `DATABASE_URL` | Neon URL with `sslmode=require` |
| `JWT_SECRET` | long random string |
| `JWT_EXPIRES_IN` | `7d` |
| `FRONTEND_URL` | your Vercel URL (set after frontend deploy) |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | your Gmail |
| `SMTP_PASS` | Gmail app password |
| `SMTP_FROM` | `MRRS <your@gmail.com>` |
| `ADMIN_NOTIFY_EMAIL` | your Gmail |

Generate a public domain in Railway Networking.

Test: `https://YOUR-SERVICE.up.railway.app/api/health`

---

## 1) Neon (database)

1. Create a free Neon project (Postgres **16**)  
2. Copy **DATABASE_URL** (with `sslmode=require`)

---

## 2) Render (alternative backend)

| Field | Value |
|-------|--------|
| Root Directory | `backend` |
| Runtime | Node |
| Build Command | `npm install --include=dev && npx prisma generate && npm run build` |
| Start Command | `npm run start:deploy` |
| Health Check Path | `/api/health` |
| Instance | Free |

Use the same env vars as Railway.

---

## 3) Vercel (frontend)

| Field | Value |
|-------|--------|
| Root Directory | `frontend` |
| Install Command | `npm install --legacy-peer-deps` |
| Build Command | `npm run build` |

Env:

| Key | Value |
|-----|--------|
| `NEXT_PUBLIC_API_URL` | Railway/Render URL (no trailing slash, no `/api`) |

Then set API `FRONTEND_URL` to the Vercel URL and redeploy the API.

### Demo logins

| Email | Password |
|-------|----------|
| `admin.mrrs@outlook.com` | `password123` |
| `emri.mbiemri@outlook.com` | `password123` |

---

## Common issues

- **`npm: not found`**: Root = `backend`, Builder = Nixpacks, no Docker custom build cmd  
- **CORS**: `FRONTEND_URL` must match Vercel exactly  
- **Emails**: Gmail App Password required  
- **Prisma**: Neon URL needs `sslmode=require`
