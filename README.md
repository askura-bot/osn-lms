This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Local Development

Aplikasi terdiri dari frontend Next.js dan backend Go (`api/index.go`). Untuk development lokal di Windows, jalankan dua terminal:

```bash
# Terminal 1 - Go API lokal (membaca .env.local, default port 8080)
npm run dev:api

# Terminal 2 - Next.js frontend (port 3000)
npm run dev
```

Next.js hanya saat `NODE_ENV=development` melakukan proxy `/api/*` ke `http://127.0.0.1:8080` (dapat diubah lewat `GO_API_ORIGIN`). Di produksi, `vercel.json` tetap mengarahkan `/api/*` ke fungsi Go Vercel.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Deployment (Vercel + Supabase)

### 1. Supabase

1. Buat project Supabase di region **Singapore (`ap-southeast-1`)**.
2. Jalankan seluruh migrasi berurutan melalui SQL Editor atau `supabase db push`:
   - `supabase/migrations/001_init.sql`
   - `supabase/migrations/002_curriculum.sql`
   - `supabase/migrations/003_sync_total_points.sql`
3. Di **Storage**, buat dua bucket publik (Public bucket: ON, batas file 1 MB):
   - `avatars` untuk foto profil siswa.
   - `lesson-assets` untuk gambar materi/soal/pembahasan.
4. Ambil kredensial dari **Project Settings**:
   - `DATABASE_URL`: pilih **Connection string → Transaction pooler (port 6543)** region `ap-southeast-1`, lalu tambahkan `?sslmode=require` dan URL-encode password.
   - `SUPABASE_URL`: Project URL (`https://<project-ref>.supabase.co`).
   - `SUPABASE_SERVICE_ROLE_KEY`: service role secret (server-only, jangan pakai anon key).
5. Tabel dilindungi RLS tanpa policy publik; seluruh akses data lewat backend Go. Setelah deployment pertama, segera ganti password akun admin default (`admin` / `qwerty123`).

### 2. Vercel

1. Import repository ke Vercel (framework Next.js, root directory repository, build command default `npm run build`).
2. Buka **Project Settings → Environment Variables**, lalu tambahkan untuk Production, Preview, dan Development:
   - `DATABASE_URL` — connection string Supavisor port `6543` dari Supabase.
   - `SUPABASE_URL` — URL project Supabase.
   - `SUPABASE_SERVICE_ROLE_KEY` — service role key (server-only).
   - `JWT_SECRET` — string acak minimal 16 karakter (disarankan `openssl rand -base64 48`).
3. Pastikan region function Singapore (`sin1`) aktif melalui `vercel.json`; rewrite `/api/*` diarahkan ke serverless function Go `api/index.go`.
4. Deploy/redeploy. Tidak ada environment variable `NEXT_PUBLIC_*` yang diperlukan; jangan pernah menaruh service role key atau `JWT_SECRET` di variabel publik.
5. Salin `.env.example` menjadi `.env.local` untuk pengembangan lokal dan isi placeholder dengan nilai asli (jangan commit file `.env*`).
