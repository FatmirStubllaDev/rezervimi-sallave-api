# MRRS API (NestJS)

Meeting Room Reservation System backend.

## Local

```bash
cp .env.example .env
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

## Deploy (Railway)

- Root Directory: `/` (this repo is backend-only)
- Builder: Railpack
- Start: `npm run start:deploy`
- Set `DATABASE_URL` (Neon), `JWT_SECRET`, `FRONTEND_URL`, `SMTP_*`

See `DEPLOY.md`.
