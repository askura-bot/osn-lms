# Product Requirements Document (PRD)

## Platform LMS Persiapan OSN Informatika (Terinspirasi TLX TOKI)

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | OSN Informatika LMS *(Nama dapat disesuaikan)* |
| **Versi Dokumen** | 3.4 (Reconciled with Current Implementation) |
| **Tanggal Pembaruan** | 2 Januari 2027 |
| **Target Pengguna** | Tentor/Guru Pembina OSN (Admin) & Siswa Bimbingan OSN (User) |
| **Tech Stack Aktual** | Next.js 16.5.1 (App Router, Turbopack), React 19.3.1, Tailwind CSS 4.3.3, Go 1.26 (Chi v5), Supabase PostgreSQL, Vercel |
| **Target Region** | Singapore (`ap-southeast-1` / Vercel `sin1`) untuk latensi minimal |

### Changelog v3.4 (dibandingkan v3.3)

- **Alur pembuatan materi baru di `/admin/curriculum`:** tombol **`+ Tambah`** pada kolom **Daftar Materi** kini membuka modal **Tambah Materi** dan tidak lagi otomatis mengarahkan Admin ke editor. Modal menyediakan aksi **`Simpan`** (default saat menekan `Enter`), **`Tambah Lagi`**, **`Edit Isi`**, dan **`Batal`**; materi tersimpan sebagai `Draft`, daftar materi diperbarui tanpa mereset seleksi kolom kiri, dan notifikasi sukses tampil sebagai teks biasa tanpa tautan/tombol `Buka Editor`. Navigasi ke `/admin/lessons/[id]/edit` hanya terjadi secara eksplisit melalui **`Edit Isi`** atau ikon **Edit**; aksi **Duplikat** dan aksi lain tetap di `/admin/curriculum`. Perubahan ini murni frontend tanpa perubahan backend Go maupun skema database Supabase.

### Changelog v3.3 (dibandingkan v3.2)

- **Materi Rangkuman:** materi tanpa Soal Latihan dan Kunci Jawaban kini dapat dipublikasikan, otomatis selesai saat pertama kali dibuka siswa, dan memberi tepat **1 poin** satu kali melalui endpoint `POST /api/student/lessons/{id}/complete` yang idempoten. Soal dan Kunci wajib berpasangan saat publish; draft tetap dapat disimpan parsial.
- **Validasi editor Admin:** hanya **Judul Materi** dan **Penjelasan Materi** bertanda wajib; Soal/Kunci berlabel opsional berpasangan dengan pesan validasi spesifik; panel Kunci Jawaban selalu terbuka menampilkan info Materi Rangkuman saat Soal dan Kunci kosong. Accordion Hide & View tetap default tertutup dan tidak auto-open saat validasi gagal.
- **Ruang belajar siswa:** desktop kini memakai panel Hide & View dengan default hanya Materi terbuka; panel yang ditutup menciut menjadi strip vertikal sticky, sementara state Soal tetap ter-mount. Materi Rangkuman tampil layar penuh tanpa tab/panel Soal, dengan pill `Selesai · 1 poin` dan auto-complete satu kali.
- **API & data:** detail dan tree siswa mengekspos `is_summary` dan `point_value`; `submit`/`unlock-hint` menolak materi rangkuman. Tidak ada migrasi SQL baru karena klasifikasi diturunkan dari Soal/Kunci kosong dan skema progres yang ada sudah mendukung idempotensi.

### Changelog v3.2 (dibandingkan v3.1)

- **Editor materi Admin:** penambahan fitur Hide & View (accordion beranimasi) pada keempat editor Tiptap—**Penjelasan Materi**, **Soal Latihan**, **Pembahasan Cara Pengerjaan**, dan **Petunjuk Pengerjaan**—beserta tombol global **`Buka Semua` / `Tutup Semua`**. Keempat editor default tertutup tanpa persistensi `localStorage`, tetap ter-mount, dan sticky toolbar dipertahankan setelah panel terbuka.

### Changelog v3.1 (dibandingkan v3.0)

- **Rekonsiliasi dokumentasi dengan kode aktual:** seluruh route halaman, endpoint Go, skema database, key `localStorage`, dan versi library disesuaikan dengan repositori.
- **Evolusi UI/UX:** penambahan sistem tema terpisah untuk area Siswa, Admin, dan Auth; sidebar vertikal sticky/collapsible; hero dashboard; kartu cuaca; serta penyegaran halaman belajar.
- **Theming dan performa:** scoping CSS per area, anti-FOUC, background pegunungan dua layer, aturan compositor, dan larangan `backdrop-blur` berlapis.
- **Produktivitas editor Admin:** auto-convert LaTeX saat paste, auto-save draft dengan debounce 3 detik, dan penyesuaian kontras gambar/rumus pada Dark Mode.
- **Navigasi Siswa:** hero `Selamat Datang`, pohon kurikulum Hide/View dua level, sticky tab switcher mobile, lightbox gambar, dan prefetching materi.
- **Leaderboard:** redesign podium lingkaran `2–1–3` terbuka dan tabel lima kolom mulai peringkat `#4` sudah dieksekusi di kode dan dicatat sebagai **Implemented**.
- **Koreksi aturan aktual:** cooldown jawaban salah menjadi 5 detik, onboarding memakai `/student/profile`, auto-save draft 3 detik, serta skema/endpoint mengikuti implementasi.
- **Catatan operasional:** penanganan proyek Supabase Free Tier yang otomatis *paused* setelah periode tanpa aktivitas.

### Legenda Status Fitur

| Status | Arti |
| :--- | :--- |
| **Implemented** | Sudah ada dan berjalan di kode saat ini. |
| **Outside Scope / Legacy** | Masih berjalan dengan implementasi lama dan belum mengikuti desain baru. |
| **Planned / Backlog** | Belum diimplementasikan atau masih berupa rencana. |

---

## 1. Ringkasan Eksekutif & Tujuan Produk

### 1.1 Latar Belakang
Pembelajaran Olimpiade Sains Nasional (OSN) bidang Informatika membutuhkan struktur materi yang sistematis—mulai dari pemrograman dasar, logika, matematika diskrit, hingga algoritma tingkat lanjut—serta sarana latihan soal interaktif dengan dukungan penulisan notasi matematika kompleks dan ilustrasi graf/geometri. Tentor yang mengajar di beberapa sekolah juga memerlukan manajemen kurikulum terpisah per sekolah, efisiensi duplikasi materi, dan pengalaman belajar siswa yang cepat serta nyaman di berbagai perangkat.

### 1.2 Tujuan Produk
1. Menyediakan platform *Learning Management System* (LMS) terstruktur dengan konsep navigasi mirip **TLX TOKI** yang disesuaikan untuk bimbingan belajar privat/sekolah.
2. Memungkinkan Admin (Tentor) mengelola kurikulum *multi-sekolah* secara dinamis (CRUD, *Draft/Published*, auto-save draft, reorder, serta duplikasi lintas sekolah).
3. Menyediakan pengalaman belajar *split-screen* di desktop dan *tab-switcher* di mobile dengan petunjuk berurutan, evaluasi jawaban singkat ala OSN dengan proteksi anti-tebak, serta *snapshot* poin permanen.
4. Membangun atmosfer kompetitif yang sehat melalui papan peringkat (*leaderboard*) terisolasi per sekolah.
5. Menjaga eksklusivitas dan siklus hidup akun siswa melalui status `pending`, `approved`, `rejected`, hingga `suspended`.
6. Menyajikan UI yang konsisten dalam Dark Mode dan Light Mode pada area Siswa, Admin, dan Auth tanpa saling memengaruhi.

### 1.3 Ringkasan Status Implementasi

| Area | Status | Catatan |
| :--- | :--- | :--- |
| Tema `.student-theme` dan `.admin-theme` | **Implemented** | Dark/Light, anti-FOUC, persistensi terpisah. |
| Tema `.auth-theme` untuk `/login` dan `/register` | **Implemented** | Mengikuti `prefers-color-scheme`, tanpa toggle dan tanpa `localStorage`. |
| Shell Siswa dan Admin (sidebar sticky/collapsible/drawer) | **Implemented** | Mode Hide/View, footer tiga tombol, preferensi tersimpan. |
| `/student/learn` dan `/student/learn/[lessonId]` | **Implemented** | Hero, pohon kurikulum Hide/View, split-screen, tab mobile, lightbox. |
| `/student/leaderboard` hasil redesign | **Implemented** | Podium terbuka `2–1–3` + tabel 5 kolom mulai `#4`. |
| `/student/profile` | **Implemented** | Onboarding dan edit profil dalam satu route. |
| `/admin/curriculum` | **Implemented** | Hero, cuaca Open-Meteo, tanggal Indonesia, empat kolom beraksen. |
| `/admin/students` | **Implemented** | Approval, suspend, ganti sekolah, reset kredensial. |
| `/admin/lessons/[id]/edit` | **Implemented** | Empat editor Tiptap, Hide & View accordion beranimasi, MathLive dinamis, LaTeX paste, auto-save draft. |
| `/pending` dan `/suspended` | **Outside Scope / Legacy** | Masih memakai `AuthShell` lama bergaya terang, belum `.auth-theme`. |
| Dashboard monitoring progres/percobaan siswa untuk Admin | **Planned / Backlog** | Belum tersedia sebagai UI khusus. |
| Migrasi `/pending` dan `/suspended` ke `.auth-theme` | **Planned / Backlog** | Belum dikerjakan. |

---

## 2. Arsitektur Teknologi, Performa & Infrastruktur

### 2.1 Stack Aktual

| Komponen | Teknologi Aktual | Peran & Implementasi |
| :--- | :--- | :--- |
| **Frontend** | Next.js `16.5.1`, React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, `@tailwindcss/turbopack` `4.3.3` | App Router dengan Turbopack, `cacheComponents: true`, dan `partialPrefetching: true` pada `next.config.ts`. |
| **Data Fetching** | `@tanstack/react-query` `^5.108.7` | Caching, stale time khusus siswa, prefetching materi `Prev`/`Next`, serta refetch terkontrol. |
| **Editor Admin** | Tiptap `3.35.2` (`@tiptap/react`, `starter-kit`, `extension-image`, `extension-placeholder`, `extension-table`, `pm`), MathLive `0.111.4` | Empat editor materi; MathLive dimuat dinamis hanya di editor Admin. |
| **Math Renderer** | KaTeX `0.19.1` | Rumus dirender menjadi HTML statis saat penyimpanan dan ditampilkan ringan di sisi siswa. |
| **Ikon** | `lucide-react` `1.92.0` | Ikon antarmuka. |
| **Kompresi Gambar** | `browser-image-compression` `^2.0.2` | Kompresi `.webp` di browser sebelum upload. |
| **Backend API** | Go `1.26.0`, Chi `v5.5.0`, JWT `v5.4.0`, pgx `v5.13.0` | Vercel Serverless Function di `api/index.go`; autentikasi JWT dan akses database melalui pooler. |
| **Database** | PostgreSQL (Supabase), Supavisor Transaction Pooler port `6543` | Skema dikelola lewat migrasi SQL di `supabase/migrations/`. |
| **Object Storage** | Supabase Storage | Bucket `avatars` dan `lesson-assets`, diunggah lewat backend Go. |
| **Hosting** | Vercel (`sin1`) + Supabase (`ap-southeast-1`) | Frontend dan function API berada di region Singapore. |

### 2.2 Isolasi Bundle MathLive

- **Aturan wajib:** `mathlive` hanya boleh dimuat di halaman editor Admin.
- `lesson-editor.tsx` memuat komponen editor secara dinamis dengan `next/dynamic` dan `ssr: false`.
- `math-formula-popup.tsx` mengimpor `mathlive` dan `mathlive/static.css`, lalu memakai font dari `/mathlive/fonts`.
- Halaman `/student/*` menggunakan HTML KaTeX statis dan **tidak boleh** mengimpor `mathlive` maupun komponen editor Admin.
- Perubahan pada area siswa wajib menjaga isolasi ini agar bundle siswa tetap ringan.

### 2.3 Penyesuaian Next.js 16

- `next.config.ts` mengaktifkan `cacheComponents` dan `partialPrefetching`, serta aturan loader Tailwind untuk Turbopack.
- Segmen privat yang bergantung pada autentikasi JWT dan data dinamis menetapkan `export const instant = false` agar validasi *instant-navigation* tidak memunculkan Insight *unrendered segment*.
- Aturan ini diterapkan pada layout dan halaman privat berikut:
  - `/student/layout.tsx`, `/student/learn`, `/student/learn/[lessonId]`, `/student/leaderboard`, `/student/profile`.
  - `/admin/layout.tsx`, `/admin/curriculum`, `/admin/students`, `/admin/lessons/[id]/edit`.
- Guard autentikasi dirender di shell dan tidak merender konten sebelum status autentikasi siap.
- Pada mode development, `next.config.ts` melakukan rewrite `/api/*` ke `GO_API_ORIGIN` (default `http://127.0.0.1:8080`). Di produksi, rewrite diatur oleh `vercel.json` ke `/api/index.go`.

### 2.4 Optimasi Rendering & Compositor

- Background penuh menggunakan pola `fixed inset-0 -z-10`, **bukan** `background-attachment: fixed`.
- Layer background memakai `contain: strict` dan `transform: translateZ(0)` agar stabil saat resize/scroll.
- Kartu kaca utama dan surface berat memakai `isolation: isolate` / `transform: translateZ(0)` untuk menjaga layer kompositor.
- **Hindari `backdrop-blur` bersarang:** kontainer kaca boleh memiliki satu lapisan blur, tetapi elemen di dalamnya tidak menumpuk blur lagi.
- Transisi memakai properti spesifik (`background-color`, `border-color`, `color`, `box-shadow`, `opacity`); **jangan memakai `transition-all`**.
- Pergantian tema background pegunungan hanya mentransisikan `opacity` layer siang/malam. Filter gambar bersifat statis; tidak ada animasi `filter`.
- Gambar materi tetap memakai `unoptimized` pada `next/image` untuk aset eksternal Supabase; background lokal memakai satu aset yang sama untuk dua layer.
- Reduced-motion dihormati untuk transisi background dan komponen utama.

### 2.5 Catatan Operasional Supabase Free Tier

- Proyek Supabase Free Tier dapat otomatis **paused** setelah sekitar **7 hari tanpa aktivitas database**.
- Gejala umum: koneksi melalui connection pooler gagal dengan pesan `tenant/user ... not found`, sehingga API Go tidak dapat mengakses database.
- Pemulihan: buka dashboard Supabase lalu **Resume project**; setelah aktif kembali, connection string semula dapat digunakan lagi.
- Pencegahan yang disarankan:
  - gunakan aplikasi secara rutin agar ada aktivitas database, atau
  - pasang ping/query ringan terjadwal ke database.
- Ini adalah catatan operasional, bukan fitur aplikasi; jangan menambahkan kredensial database ke sisi klien untuk keperluan ping.

---

## 3. Peran Pengguna & Hak Akses

### 3.1 Admin (Tentor / Guru)
* **Autentikasi:** Login menggunakan `username` dan `password`; token JWT berlaku 7 hari dan status/role dicek ulang ke database pada setiap request.
* **Manajemen Siswa:**
  * Melihat daftar siswa dengan tab Semua, Menunggu Approval (`pending`), Aktif (`approved`), dan Suspended (`suspended`).
  * Menyetujui (`approved`), menolak (`rejected`), atau menangguhkan (`suspended`) akun siswa.
  * Mengubah sekolah siswa, mengganti username, dan me-reset password melalui modal kredensial.
  * Siswa `suspended` tidak dapat login maupun muncul di leaderboard aktif tanpa menghapus riwayat belajarnya.
* **Manajemen Kurikulum (CRUD + Reorder + Auto-Save Draft + Duplikasi Lintas Sekolah):**
  * Mengelola Folder Sekolah (L1), Bidang Utama (L2), Sub-Bidang (L3), dan Unit Pembelajaran (L4).
  * Mengatur status `draft`/`published`, urutan, serta menyalin folder/materi lintas sekolah.
* **Editor Materi:**
  * Mengelola empat editor Tiptap, kunci jawaban OSN, petunjuk berurutan, gambar, dan rumus LaTeX/KaTeX.
* **Monitoring:** Dashboard khusus untuk progres pengerjaan, jumlah percobaan, dan agregasi poin siswa **belum diimplementasikan** dan berstatus Backlog. Data `total_points` tersedia di backend, tetapi belum ditampilkan sebagai dashboard monitoring di UI Admin saat ini.

### 3.2 User (Siswa)
* **Registrasi & Login:**
  * Mendaftar mandiri menggunakan `username` dan `password`; akun baru berstatus `pending`.
  * Tidak dapat mengakses materi sebelum disetujui Admin.
  * Akun `suspended` ditolak saat login dengan halaman pemberitahuan.
* **Onboarding & Profil:**
  * Setelah approved dan login pertama kali (`is_profile_completed = false`), siswa diarahkan ke **`/student/profile`** untuk mengisi Nama Lengkap, Sekolah, Kelas (`X`/`XI`), dan Foto Profil opsional.
  * Setelah profil disimpan, `school_id` terkunci bagi siswa.
  * Siswa hanya dapat mengubah Nama Lengkap, Kelas, dan Foto Profil. Username, password, dan sekolah tidak dapat diubah dari halaman profil siswa.
* **Aktivitas Belajar:**
  * Mengakses hierarki kurikulum `published` sesuai sekolahnya.
  * Membaca materi, membuka petunjuk berurutan, mengirim jawaban singkat, melihat pembahasan setelah benar, dan memantau leaderboard sekolah.

---

## 4. Hierarki Konten & Kurikulum Standar OSN

### 4.1 Struktur Hierarki Dinamis (4 Level)
```text
Level 1: Folder Sekolah (Contoh: SMA N 1 Demak, SMA N 2 Semarang)
  └── Level 2: Folder Bidang Utama (Contoh: 1. Dasar-dasar Pemrograman)
        └── Level 3: Folder Sub-Bidang (Contoh: Percabangan dan Perulangan)
              └── Level 4: Unit Pembelajaran [Draft / Published] (Materi + Soal + Petunjuk + Pembahasan)
```

### 4.2 Template Silabus Referensi (10 Bidang Utama OSN Informatika)
1. **Dasar-dasar Pemrograman:** Sintaks & semantik dasar bahasa OSN (C++), variabel, tipe data, ekspresi & *assignment*, masukan/keluaran dasar, percabangan & perulangan, fungsi & parameter.
2. **Operasi Logika dan Bitwise:** Operator logika dasar (konjungsi, disjungsi, implikasi, biimplikasi, XOR), tabel kebenaran, Modus Ponens & Modus Tollens.
3. **Aritmetika:** Bilangan bulat (operasi, perpangkatan, perbandingan), sifat bilangan bulat (tanda, paritas, keterbagian), operasi modular dasar, perpangkatan modular, bilangan prima, pecahan & persentase, teori bilangan, teori himpunan.
4. **Aturan Berhitung:** Aturan penjumlahan & perkalian, barisan aritmetika & geometri, bilangan Fibonacci, permutasi & kombinasi, probabilitas, *Pigeonhole principle*, prinsip inklusi-eksklusi, segitiga Pascal & teorema binomial.
5. **Rekursi:** Konsep rekursi, fungsi matematis rekursi, prosedur rekursi sederhana, *Divide-and-conquer*, *Backtracking*.
6. **Pencarian dan Pengurutan:** *Linear search*, *Binary search*, *Bubble sort*, *Insertion sort*, *Quicksort*, *Merge sort*, *Heapsort*.
7. **Strategi Pemecahan Masalah:** *Brute-force / Complete search* (dan *pruning*), *Greedy*, *Divide-and-conquer*, *Dynamic programming*.
8. **Struktur Data:** Tipe data primitif (`bool`, `int`, `char`, `float`), *Array* (1D & multidimensi), *String* & operasinya, *Stack* & *Queue*, *Binary heap*, *Disjoint set* (DSU), *Point Update & Range Query* (*Fenwick tree* / *Segment tree*).
9. **Graf dan Tree:** *Tree* dasar (*rooted tree*), graf berarah & tak berarah, graf berbobot & tak berbobot, representasi graf (*adjacency list*, *adjacency matrix*, *edge list*), penjelajahan graf (BFS, DFS, keterhubungan), *Shortest path* (Dijkstra, Bellman-Ford, Floyd-Warshall), *Minimum spanning tree* (Prim, Kruskal), *Lowest common ancestor* (LCA).
10. **Geometri Dasar:** Garis, segmen garis, sudut, segitiga, persegi, persegi panjang, lingkaran, titik & koordinat Kartesius 2D, jarak Euclidean, Teorema Pythagoras, definisi *Convex hull*.

---

## 5. Sistem Desain, Theming & Scoping CSS

Seluruh gaya tema berada di `src/app/globals.css` dan di-scope ke kelas area masing-masing agar tidak saling memengaruhi.

### 5.1 Ringkasan Scope & Persistensi

| Area | Scope CSS | Atribut `<html>` | Key `localStorage` | Mode Default |
| :--- | :--- | :--- | :--- | :--- |
| Siswa | `.student-theme` | `data-student-theme` | `osn-lms-student-theme` | `prefers-color-scheme` |
| Admin | `.admin-theme` | `data-admin-theme` | `osn-lms-admin-theme` | `prefers-color-scheme` |
| Auth | `.auth-theme.auth-login` / `.auth-theme.auth-register` | Tidak ada | Tidak ada | `@media (prefers-color-scheme)` |
| Sidebar Siswa | `.student-theme` | — | `osn-lms:student-sidebar-mode` | `view` |
| Sidebar Admin | `.admin-theme` | — | `osn-lms-admin-sidebar` | `hide` |
| Collapse Kurikulum Siswa | `/student/learn` | — | `osn-lms:student-curriculum-collapse:{userId}` | Semua terbuka |
| Preferensi Auth | — | — | — | Mengikuti sistem |

Key lain: token autentikasi disimpan di `localStorage` dengan key `osn_lms_token`.

### 5.2 Student Theme — Midnight Indigo / Soft Lavender Glass

- **Scope:** `.student-theme`, dengan atribut `<html>` `data-student-theme="dark"` atau `"light"`.
- **Dark Glassmorphism (Midnight Indigo):** permukaan gelap semi-transparan, aksen ungu, emerald/amber sebagai warna semantik, bayangan kaca lembut.
- **Light (Soft Lavender Glass):** permukaan putih/lavender lembut, teks slate gelap, border ungu tipis.
- **Inisialisasi anti-FOUC:** skrip inline di `<head>` membaca `localStorage`; jika kosong atau tidak valid, memilih `prefers-color-scheme`; jika terjadi error, fallback ke `dark`.
- **Toggle:** tombol di footer sidebar siswa mengganti mode dan menyimpan key `osn-lms-student-theme`; perubahan mengikuti preferensi sistem hanya selama pengguna belum memilih manual.
- **Scoping:** aturan siswa tidak aktif di `/admin/*`, `/login`, `/register`, maupun halaman non-siswa lain.
- **Helper semantik:** kelas seperti `student-glass`, `student-glass-soft`, `student-glass-inset`, `student-badge-*`, `student-podium-*`, dan token `--student-*`.

### 5.3 Admin Theme — Glassmorphism + Aksen Neon Lembut

- **Scope:** `.admin-theme` pada layout Admin, dengan atribut `data-admin-theme`.
- **Dark/Light:** keduanya memakai permukaan kaca dan aksen neon lembut; default mengikuti `prefers-color-scheme`.
- **Anti-FOUC:** skrip inline di `<head>` membaca `osn-lms-admin-theme`; fallback error ke `light`.
- **Persistensi terpisah:** tema Admin tidak memengaruhi tema Siswa.
- **Sidebar:** preferensi mode disimpan di `osn-lms-admin-sidebar` dengan nilai `collapsed`/`expanded`, default `collapsed` (Hide). Pada `/admin/lessons/[id]/edit`, sidebar tampil collapsed otomatis tanpa menimpa preferensi manual halaman lain.
- **Aksen kolom kurikulum:** Sekolah = Violet, Bidang Utama = Indigo/Blue, Sub-Bidang = Cyan, Daftar Materi = Emerald.
- **Stage editor:** gambar/rumus di dalam `.tiptap-content` memiliki aturan khusus Dark Mode, termasuk pengecualian `img.ProseMirror-separator` dan `ProseMirror-trailingBreak` dari alas putih gambar.
- **MathLive:** variabel warna `math-field` dan keyboard yang dipasang di `<body>` di-scope melalui atribut `<html>` agar kontras di kedua tema.

### 5.4 Auth Theme — Otomatis Mengikuti Sistem

- **Scope:** `.auth-theme`, dengan varian `.auth-login` dan `.auth-register` melalui komponen `AuthGlassShell`.
- **Halaman yang memakai:** `/login` (aksen **Violet–Indigo**) dan `/register` (aksen **Indigo–Cyan**).
- **Tidak ada tombol toggle**, tidak menulis ke `localStorage`, dan tidak memakai gambar pegunungan. Latar berupa *ambient radial glow* dekoratif dengan `fixed inset-0 -z-10`.
- **Mode:** mengikuti `@media (prefers-color-scheme)` sepenuhnya lewat CSS, termasuk `color-scheme`.
- **Autofill Chromium:** input `:-webkit-autofill` diberi inset box-shadow sesuai token `--auth-autofill-bg` agar tidak muncul kotak putih/kuning yang merusak Dark Mode.
- **Native select:** `<select class="ui-input">` dan `<option>` diberi warna latar/teks sesuai mode; `color-scheme: inherit` diterapkan.
- **Status halaman lain:**
  - `/pending` dan `/suspended` **belum** memakai `.auth-theme`; keduanya masih memakai `AuthShell` lama dengan latar terang dan tidak memiliki Dark Mode. Status: **Outside Scope / Legacy**.

### 5.5 Background Pegunungan Dinamis

- Aset tunggal: **`/images/mountain-bg.webp`**, ukuran aktual **31.238 byte** (±30,5 KB).
- **Pendekatan satu gambar, dua layer:**
  - Layer siang dan malam memakai file yang sama sehingga browser hanya mengunduh satu aset.
  - Tema hanya mentransisikan `opacity` layer; filter `brightness`/`contrast`/`saturate` bersifat statis.
  - Scrim overlay siang/malam menjaga kontras teks; malam memiliki bintang dekoratif.
- **Area Siswa:** background dipasang di `/student/layout.tsx`; route `/student/learn/[lessonId]` mendapat scrim tambahan melalui `:has([data-lesson-room])`.
- **Area Admin:** `AdminBackground` memakai aset yang sama; route `/admin/lessons/[id]/edit` mendapat scrim tambahan melalui kelas `is-active` pada `admin-bg-edit-scrim`.

---

## 6. Spesifikasi Fungsional Halaman & Fitur

### 6.1 Alur Autentikasi, Approval, Onboarding & Suspend

1. **Registrasi:** siswa mengisi `username`, `password`, dan konfirmasi password. Akun disimpan dengan `role = 'student'`, `status = 'pending'`.
2. **Penahanan Akses:**
   - `pending`: diarahkan ke `/pending` dengan pesan menunggu persetujuan Guru/Tentor.
   - `suspended`: diarahkan ke `/suspended` dengan pesan akun dinonaktifkan.
   - `rejected`: tidak dapat login.
3. **Approval Admin:** Admin menyetujui akun melalui `/admin/students`; status berubah menjadi `approved`.
4. **Onboarding Profil:** siswa approved dengan `is_profile_completed = false` diarahkan ke **`/student/profile`** untuk mengisi Nama Lengkap, Sekolah, Kelas (`X`/`XI`), dan Foto Profil opsional. Setelah disimpan, sekolah terkunci bagi siswa.
5. **Login & Sesi:** frontend menyimpan token di `localStorage` (`osn_lms_token`). Backend memverifikasi JWT lalu membaca ulang user dari database pada setiap request sehingga perubahan status/role berlaku segera, tanpa menunggu token kedaluwarsa.

### 6.2 Layout Siswa (`/student/*`)

**Status: Implemented**

- Tema siswa memakai `.student-theme` dan background pegunungan dari layout.
- **Sidebar vertikal sticky** di desktop dan **drawer overlay** di mobile (`< md`).
- **Dua mode sidebar:**
  - **Hide:** hanya ikon, dengan tooltip/aria-label.
  - **View:** ikon dan teks.
- State mode disimpan di `localStorage` key `osn-lms:student-sidebar-mode`.
- Header desktop berisi nama/sekolah/poin lama sudah dihapus; navigasi utama berada di sidebar.
- Footer sidebar memiliki **3 tombol berurutan:**
  1. **Dark/Light** (toggle tema).
  2. **Hide/View** (toggle mode sidebar).
  3. **Keluar** (logout).
- Di mobile, drawer menampilkan navigasi dan kontrol yang sama dengan tata letak ringkas; menutup drawer mengembalikan fokus ke halaman.
- Tidak ada `backdrop-blur` berlapis pada item di dalam kartu kaca.

### 6.3 Halaman Belajar Siswa (`/student/learn`)

**Status: Implemented**

- **Hero card** berisi sapaan **`Selamat Datang, {username}`** dan kutipan Nikola Tesla.
- **Nested card Progres Materi** di sisi kanan hero, menggantikan header teks lama; menampilkan ringkasan progres belajar.
- **Pohon kurikulum dua level independen:**
  - Level **Bidang** dan **Sub-Bidang** dapat dibuka/tutup sendiri-sendiri.
  - Animasi collapse memakai CSS `grid-template-rows` (bukan tinggi tetap) dan transisi properti spesifik.
  - Tombol **Buka Semua** dan **Tutup Semua** tersedia.
  - Saat kelompok tertutup, ringkasan progres tetap tampil.
  - State collapse disimpan per user di `localStorage` key `osn-lms:student-curriculum-collapse:{userId}`.
- Navigasi materi mengikuti hierarki `published` untuk sekolah siswa; materi draft tidak muncul.
- Materi berikutnya/sebelumnya di-prefetch melalui TanStack Query.

### 6.4 Ruang Belajar (`/student/learn/[lessonId]`)

**Status: Implemented**

- **Desktop (`>= 768px`) — dual panel Hide & View:**
  - Default setiap materi: hanya panel Materi terbuka; Soal & Jawab tertutup menjadi strip vertikal sticky `w-12`–`w-14` berisi ikon, label vertikal, dan `aria-label`.
  - Saat kedua panel terbuka, keduanya tampil side-by-side; panel dapat disembunyikan lewat tombol di header. Minimal satu panel selalu terbuka; panel terakhir tidak dapat ditutup.
  - Materi memuat **Penjelasan Materi** dengan KaTeX statis, blok kode gelap, tabel yang dapat di-scroll horizontal, serta gambar dengan alas terang pada Dark Mode.
  - Panel Soal memuat potensi poin, soal, petunjuk berurutan, input jawaban, tombol Submit, dan navigasi Prev/Next.
  - Setelah jawaban benar, **Kunci Jawaban Resmi** dan **Pembahasan Cara Pengerjaan** muncul di panel Materi.
  - State jawaban, petunjuk, dan cooldown tetap ter-mount saat panel Soal disembunyikan; panel tersembunyi diberi `inert` dan `aria-hidden`. State panel di-reset per `lessonId` tanpa `localStorage`.
- **Mobile/tablet (`< 768px`) — sticky tab switcher (materi soal):**
  - Tab menempel di atas dengan label **`[Materi]`** dan **`[Soal & Jawab]`**.
  - Perpindahan tab mempertahankan state jawaban/petunjuk.
- **Materi Rangkuman (`is_summary = true`):**
  - Tidak merender panel Soal maupun tab switcher mobile sama sekali; Materi memakai lebar penuh dengan navigasi Prev/Next dan pill status **`Selesai · 1 poin`**.
  - Setelah data lesson termuat dan `is_summary && !is_solved`, frontend memanggil `POST /api/student/lessons/{id}/complete` satu kali (guard ref untuk Strict Mode/refresh), lalu memperbarui cache dan menginvalidasi detail, tree, leaderboard, serta profil/user.
  - Kegagalan jaringan menampilkan notice ringan dengan tombol coba lagi; retry aman karena endpoint idempoten. GET lesson tetap bebas efek samping.
- **Keterbacaan konten:**
  - Rumus KaTeX statis, blok kode berlatar gelap, tabel dengan wrapper `overflow-x-auto`.
  - Gambar diagram diberi alas terang agar kontras di Dark Mode; `img.ProseMirror-separator` dikecualikan.
  - Klik gambar membuka **Lightbox/Zoom**; tombol tutup dan keyboard didukung.
- **Interaksi jawaban:**
  - Input dinormalisasi menjadi kapital tanpa spasi.
  - Jawaban salah memicu cooldown **5 detik**; sisa waktu dikirim backend dan ditampilkan di UI.
  - Petunjuk wajib dibuka berurutan.
- **Navigasi:** tombol Prev/Next bebas digunakan; data tetangga di-prefetch. Cooldown dan validasi tetap ditegakkan di server.

### 6.5 Leaderboard Sekolah (`/student/leaderboard`)

**Status: Implemented** — redesign sudah dieksekusi di `leaderboard-client.tsx` dan token terkait di `globals.css`.

- **Sumber data:** `GET /api/student/leaderboard`; urutan dan tie-breaker mengikuti backend. Frontend tidak menghitung ulang peringkat dan tidak menampilkan indikator naik/turun.
- **Pemisahan data:** setelah salinan array diurutkan berdasarkan `rank`, `topThree = entries.slice(0, 3)` untuk podium dan `others = entries.slice(3)` untuk tabel.
- **Header halaman:**
  - Hanya judul **`Leaderboard Sekolah`**; label atas dan paragraf deskripsi sekolah sudah dihapus.
  - Kartu ringkas **`PERINGKATMU`** tetap ada di kanan judul dan tersusun vertikal rapi di mobile, menampilkan peringkat dan total poin user aktif.
- **Podium lingkaran terbuka `2–1–3`:**
  - Dirender langsung di atas background pegunungan tanpa kartu/pembungkus kaca.
  - Formasi horizontal `2 (kiri) – 1 (tengah) – 3 (kanan)` di semua ukuran layar, dengan avatar tengah paling besar dan lebih tinggi.
  - Peringkat 1 memakai ring emas/amber, ikon `Crown` di atas lingkaran, dan glow statis.
  - Peringkat 2 memakai ring perak/cyan-indigo; peringkat 3 memakai ring perunggu/amber-oranye.
  - Lencana angka kecil berbentuk lingkaran menempel di tepi bawah avatar dan memakai `entry.rank` asli (aman untuk tie).
  - Avatar tanpa foto menampilkan inisial user.
  - Info di bawah avatar: `@username`, badge **`Kamu`** untuk user login, `Kelas {kelas}`, dan pill poin bertrofi. Nama lengkap tidak ditampilkan.
  - Teks memakai token kontras dan shadow terkontrol untuk Dark/Light Mode di atas background.
  - Bila slot kosong (siswa < 3), tampil lingkaran placeholder `border-dashed`, ikon user redup, lencana angka, dan teks **`Belum ada`** tanpa aksi.
- **Tabel peringkat mulai `#4`:**
  - Kartu kaca terpisah memakai `.student-glass` dengan `isolation: isolate` dan `transform: translateZ(0)`, tanpa blur bersarang.
  - Tidak ada bar header “Peringkat Lengkap”, jumlah siswa, atau badge “Urut peringkat”; tabel langsung dimulai dengan header kolom.
  - Hanya lima kolom: **PERINGKAT**, **FOTO PROFIL**, **USERNAME**, **KELAS**, **TOTAL POIN**.
  - Pembungkus `overflow-x-auto` untuk layar mobile.
  - Baris user aktif mendapat badge **`Kamu`** dan highlight lembut.
  - Jika kosong, kontainer dan header kolom tetap tampil dengan pesan **`Belum ada siswa di peringkat #4 ke bawah`**.
- **Kartu aturan:** **`Aturan Sistem Poin & Tie-Breaker`** tetap berada di bagian bawah.
- **Tie-breaker:** `total_points DESC`, lalu `username ASC`; aturan lengkap ditampilkan di kartu aturan.

### 6.6 Profil Siswa (`/student/profile`)

**Status: Implemented**

- Route yang sama menangani onboarding awal dan edit profil setelah profil lengkap.
- Field:
  - Nama Lengkap (dapat diedit).
  - Kelas `X`/`XI` (dapat diedit).
  - Sekolah (wajib saat onboarding; terkunci permanen setelah profil lengkap).
  - Username, password, dan sekolah tidak dapat diubah siswa setelah terkunci; perubahan diajukan ke Admin.
  - Foto Profil opsional dengan kompresi `.webp` sebelum upload.
- Tampilan mengikuti tema siswa (Dark/Light), kartu kaca, tombol aksi, dan pesan error/sukses.
- Upload avatar memakai batas 150 KB dan sisi terpanjang 400 px.

### 6.7 Layout Admin (`/admin/*`)

**Status: Implemented**

- Scope `.admin-theme`, background pegunungan, dan sidebar vertikal sticky yang dapat diciutkan.
- **Default mode:** Hide (ikon saja).
- **Mode View:** ikon + teks; state disimpan di `osn-lms-admin-sidebar`.
- **Pengecualian editor:** `/admin/lessons/[id]/edit` otomatis menampilkan sidebar mode ciut tanpa menimpa preferensi manual halaman lain.
- **Drawer mobile:** minimalis, overlay, dan menampilkan navigasi yang sama.
- Header desktop dikosongkan; informasi navigasi berada di sidebar.
- Footer sidebar memiliki **3 tombol berurutan:** **Dark/Light → Hide/View → Keluar**.

### 6.8 Manajemen Kurikulum Admin (`/admin/curriculum`)

**Status: Implemented**

- **Hero card khusus halaman ini:** label **`MANAJEMEN MATERI`** dan sapaan **`Selamat Datang`**.
- **Nested card Cuaca Hari Ini:**
  - Menggunakan **Open-Meteo API gratis tanpa API key**.
  - Menampilkan ikon, suhu, dan kondisi cuaca.
  - Mendeteksi lokasi browser melalui geolocation; jika ditolak/tidak tersedia memakai **Semarang** sebagai fallback.
  - Cache cuaca disimpan di `sessionStorage`; kegagalan storage diabaikan tanpa menghentikan tampilan.
- **Nested card tanggal:** menampilkan Hari, Tanggal, Bulan, dan Tahun dengan format Indonesia (`id-ID`).
- **Empat kolom kurikulum** dengan aksen neon berbeda:
  1. **Sekolah** — Violet.
  2. **Bidang Utama** — Indigo/Blue.
  3. **Sub-Bidang** — Cyan.
  4. **Daftar Materi** — Emerald.
- Tiap level mendukung CRUD, reorder, dan modal duplikasi lintas sekolah; status materi Draft/Published ditampilkan di kolom materi.
- Aksi hapus/duplikasi memakai modal konfirmasi, bukan `window.confirm`.
- **Alur pembuatan materi baru — Implemented (frontend-only):**
  - Klik **`+ Tambah`** pada kolom **Daftar Materi** membuka modal **Tambah Materi**. Setelah materi disimpan, Admin tidak lagi otomatis diarahkan ke `/admin/lessons/[id]/edit`, sehingga Admin dapat membuat seluruh daftar judul materi sebagai `Draft` terlebih dahulu dan mengisi konten tiap materi kemudian.
  - Aksi di modal Tambah Materi:
    - **`Simpan`** *(aksi default, juga dipicu tombol `Enter`)*: menyimpan materi baru sebagai `Draft`, menutup modal, memperbarui daftar materi pada Sub-Bidang aktif tanpa mereset seleksi `Sekolah` / `Bidang Utama` / `Sub-Bidang`, menampilkan notifikasi sukses, dan tetap berada di `/admin/curriculum`.
    - **`Tambah Lagi`**: menyimpan materi baru sebagai `Draft`, memperbarui daftar materi di belakang modal tanpa mereset seleksi aktif, menampilkan notifikasi sukses di dalam modal, membiarkan modal tetap terbuka, mengosongkan input judul, dan mengembalikan fokus ke input judul untuk input beruntun.
    - **`Edit Isi`**: menyimpan materi baru sebagai `Draft`, menutup modal, lalu mengarahkan Admin ke `/admin/lessons/[id]/edit` milik materi yang baru dibuat.
    - **`Batal`**: menutup modal tanpa menyimpan.
  - Validasi judul wajib diisi dan maksimal 200 karakter; error validasi maupun kegagalan request ditampilkan di dalam modal tanpa menutup modal atau menghapus isi input. Selama proses penyimpanan, seluruh tombol aksi dinonaktifkan, indikator loading hanya tampil pada tombol yang sedang diklik, dan *double-submit* dicegah.
  - Notifikasi sukses menggunakan teks biasa `Materi "{judul}" berhasil ditambahkan sebagai Draft.` tanpa tautan atau tombol `Buka Editor`; pada aksi **`Tambah Lagi`**, notifikasi tampil di dalam modal agar tetap terlihat jelas dan tidak menimbulkan lompatan layout di belakang modal.
  - Aksi lain di kolom **Daftar Materi**—termasuk **Duplikat** dan reorder—tetap berada di `/admin/curriculum`. **Duplikat** memperbarui daftar materi aktif tanpa mereset seleksi kolom kiri. Navigasi ke `/admin/lessons/[id]/edit` hanya dipicu secara eksplisit melalui ikon **Edit** atau tombol **`Edit Isi`**.
  - Perubahan alur ini murni di sisi frontend; tidak ada perubahan pada backend Go maupun skema database Supabase.

### 6.9 Manajemen Siswa Admin (`/admin/students`)

**Status: Implemented**

- Tema kaca/neon Admin, tabel responsif, dan modal.
- Tab filter: **Semua**, **Menunggu Approval**, **Aktif**, **Suspended**.
- Kolom identitas siswa, username, kelas, sekolah, dan status dengan badge berwarna.
- Aksi:
  - Approve siswa `pending`.
  - Suspend siswa `approved` (dan aktifkan kembali jika diperlukan).
  - Ganti sekolah melalui modal.
  - Reset kredensial/username melalui modal.
- Belum ada tampilan khusus monitoring progres, jumlah percobaan, atau total poin per siswa di halaman ini (Backlog).

### 6.10 Editor Materi Admin (`/admin/lessons/[id]/edit`)

**Status: Implemented**

- Empat editor Tiptap:
  1. **Penjelasan Materi**
  2. **Soal Latihan**
  3. **Pembahasan Cara Pengerjaan**
  4. **Petunjuk Pengerjaan** (daftar petunjuk berurutan)
- **Validasi publish & Materi Rangkuman — Implemented:**
  - Hanya **Judul Materi** dan **Penjelasan Materi** bertanda wajib (`*`). **Pembahasan** dan **Petunjuk** selalu opsional.
  - **Soal Latihan** dan **Kunci Jawaban** berlabel opsional tetapi berpasangan. Publish/Simpan Perubahan ditolak bila hanya salah satunya terisi, dengan pesan `Kunci jawaban wajib diisi jika soal latihan diisi.` atau `Soal latihan wajib diisi jika kunci jawaban diisi.`
  - Penjelasan Materi wajib berisi konten nyata saat publish; HTML kosong seperti `<p></p>` atau `<p><br></p>` dianggap kosong. Gambar, `.katex`, dan `data-latex` dianggap terisi.
  - **Simpan Draft** dan auto-save draft tetap parsial: aturan publish di atas tidak diterapkan pada draft.
  - Panel **Kunci Jawaban** yang selalu terbuka menampilkan info ringan saat Soal dan Kunci kosong: materi menjadi Materi Rangkuman dan otomatis selesai dengan 1 poin saat dibuka siswa.
  - Error validasi tidak membuka accordion editor secara otomatis.
- **Hide & View (Accordion Beranimasi) — Implemented:**
  - Keempat editor dibungkus accordion terpisah dan **default tertutup semua** setiap kali halaman edit dibuka. State collapse **tidak disimpan** ke `localStorage`.
  - Baris tombol global **`Buka Semua`** dan **`Tutup Semua`** ditempatkan di atas daftar keempat kartu editor, mengikuti gaya `.admin-theme` Dark/Light glassmorphism + neon.
  - Header tiap kartu editor menjadi trigger `<button type="button">` penuh dengan `aria-expanded` dan `aria-controls`, berisi nomor langkah, judul, deskripsi yang sudah ada, serta ikon Chevron yang berotasi `duration-300 ease-out`. Header **tidak** menampilkan badge status `Terisi`/`Kosong`.
  - Animasi memakai CSS murni: transisi `grid-template-rows: 0fr ↔ 1fr` dan `opacity` selama 300 ms `ease-out`, menghormati `prefers-reduced-motion`, tanpa library animasi baru dan tanpa `transition-all`.
  - Komponen editor Tiptap **tetap ter-mount** saat tertutup (bukan conditional render), sehingga riwayat undo/redo, rumus KaTeX, upload gambar, auto-convert LaTeX paste, dan auto-save draft tetap utuh. Saat tertutup, panel diberi `inert` agar navigasi keyboard tidak masuk ke editor tersembunyi.
  - Inner wrapper memakai `overflow: hidden` saat tertutup dan selama animasi buka/tutup. Setelah animasi buka selesai, `overflow` dilepas menjadi `visible` agar `position: sticky` pada toolbar Tiptap dan kontrol tabel tetap berfungsi saat halaman di-scroll; saat mulai menutup, `overflow: hidden` diterapkan kembali.
  - Panel sticky **Kunci Jawaban** di sisi kanan tetap **selalu terbuka** tanpa tombol Hide & View. Error validasi saat menyimpan/mempublish **tidak** memicu auto-open editor.
  - Popup MathLive dirender di luar wrapper accordion sehingga tidak terpotong saat editor terbuka.
- **MathLive dinamis** hanya untuk menyusun rumus di Admin; hasilnya dirender menjadi HTML KaTeX statis saat disimpan.
- **Auto-Convert LaTeX on Paste (`Ctrl+V` / `Cmd+V`):**
  - Mendeteksi delimiter `$$...$$`, `\[...\]`, `\(...\)`, dan `$...$` yang ketat.
  - Mengekstrak LaTeX dari HTML KaTeX `<annotation encoding="application/x-tex">`.
  - Melewati blok kode, `<code>`, `pre`, elemen MathLive/KaTeX yang sudah ada, dan node non-teks.
  - Memvalidasi dengan `katex.renderToString(..., { throwOnError: true })`; ekspresi gagal dikembalikan aman sebagai teks tanpa merusak konten.
  - Mempertahankan format HTML lain dan paste gambar screenshot.
  - Mendukung undo `Ctrl+Z`.
  - Menampilkan notifikasi jumlah rumus LaTeX yang dikonversi.
- **Auto-save draft:**
  - Debounce **3 detik** setelah Admin berhenti mengetik.
  - Hanya berlaku untuk materi berstatus `draft`; materi `published` disimpan manual untuk menghindari perubahan tak sengaja.
  - Memanggil `PATCH /api/admin/lessons/{id}/autosave` dan menampilkan status simpan/error.
- **Konten & tampilan:**
  - Kunci Jawaban OSN isian singkat, gambar via upload/drag/paste dengan kompresi, tabel, dan blok kode.
  - Dark Mode memberi alas putih pada gambar di `.tiptap-content`, dengan pengecualian `img.ProseMirror-separator` dan `ProseMirror-trailingBreak`.
  - Toolbar sticky dan panel **Kunci Jawaban** memakai offset sticky yang disesuaikan agar tidak tertutup header/elemen sticky lain; pada editor dalam accordion, sticky toolbar aktif setelah `overflow: hidden` wrapper dilepas saat panel selesai terbuka.
- **Upload gambar materi:** kompresi `.webp` maksimal 400 KB, sisi terpanjang 1440 px; hasil diunggah ke bucket `lesson-assets`.

### 6.11 Upload & Kompresi Gambar Client-Side

**Status: Implemented**

- Mendukung klik tombol upload, drag-and-drop, dan paste di editor Admin.
- Preset kompresi di `src/utils/compressImage.ts`:
  - **Avatar:** maksimal 150 KB, sisi terpanjang 400 px, `.webp`.
  - **Materi/soal/pembahasan:** maksimal 400 KB, sisi terpanjang 1440 px, `.webp`.
- Worker library kompresi tersedia di `/js/browser-image-compression.js`.
- Frontend selalu mengirim hasil kompresi berformat `.webp`. Backend `POST /api/upload` menerima gambar `webp`, `jpeg`, `png`, atau `gif` dengan batas payload 1 MB dan memilih bucket berdasarkan input.

### 6.12 Area Publik & Auth (`/login`, `/register`, `/pending`, `/suspended`)

| Route | Komponen | Tema | Status |
| :--- | :--- | :--- | :--- |
| `/login` | `AuthGlassShell` varian `login` | `.auth-theme.auth-login`, Violet–Indigo, mengikuti sistem | **Implemented** |
| `/register` | `AuthGlassShell` varian `register` | `.auth-theme.auth-register`, Indigo–Cyan, mengikuti sistem | **Implemented** |
| `/pending` | `AuthShell` lama | Latar terang `bg-slate-50`, tanpa Dark Mode | **Outside Scope / Legacy** |
| `/suspended` | `AuthShell` lama | Latar terang `bg-slate-50`, tanpa Dark Mode | **Outside Scope / Legacy** |

- `/pending` dan `/suspended` tetap menampilkan pesan status dan tautan keluar/login, tetapi belum dimigrasikan ke `.auth-theme`.
- Migrasi keduanya ke `.auth-theme` dicatat sebagai backlog, bukan bagian dari implementasi saat ini.

---

## 7. Aturan Bisnis, Penilaian & Keamanan

### 7.1 Format Jawaban
- Input jawaban menghapus spasi dan mengubah huruf menjadi kapital (`UPPERCASE`).
- Format jawaban: angka (contoh `128`, `-15`) atau huruf kapital tanpa spasi (contoh `YA`, `TIDAK`).

### 7.2 Cooldown Anti-Tebak
- Jawaban **salah** memicu cooldown **5 detik** sebelum submit berikutnya.
- Backend menyimpan `last_wrong_attempt_at` dan memvalidasi sisa waktu; frontend menampilkan hitung mundur.
- `attempt_count` dicatat setiap percobaan salah.
- Jawaban benar tidak memicu cooldown.

### 7.3 Petunjuk Berurutan
- Siswa hanya dapat membuka petunjuk berikutnya (`hints_opened + 1`).
- Status `hints_opened` disimpan permanen di `student_progress`; membuka petunjuk mengurangi poin yang masih bisa diperoleh.

### 7.4 Perhitungan & Snapshot Poin
- Rumus poin saat benar:

  $$\text{Poin Didapat} = \max\Big(1,\; (1 + N_{\text{total\_petunjuk}}) - N_{\text{petunjuk\_dibuka}}\Big)$$

- Saat pertama kali benar, `points_earned` disimpan permanen di `student_progress` dan ditambahkan secara atomik ke `users.total_points`.
- Perubahan jumlah petunjuk di kemudian hari tidak mengubah poin siswa yang sudah selesai.
- Materi hanya dapat memicu poin sekali; submit ulang setelah selesai tidak menambah poin.

### 7.5 Leaderboard & Tie-Breaker
- Hanya siswa dengan `school_id` sama, `status = approved`, `role = student`, dan `is_profile_completed = true`.
- Urutan: `total_points DESC`, lalu `username ASC`.
- Backend mengembalikan `rank`; frontend memakai rank tersebut apa adanya.
- Tidak ada riwayat peringkat, sehingga indikator naik/turun tidak ditampilkan.

### 7.6 Keamanan API & Isolasi Akses
- Setiap request terproteksi memverifikasi Bearer JWT dan membaca ulang user dari database; status `pending`/`rejected`/`suspended` langsung diblokir.
- RBAC ditegakkan dengan `RequireRole("student")` dan `RequireRole("admin")`.
- Materi `draft` tidak dapat diakses siswa.
- `correct_answer` dan pembahasan tidak dikirim sebelum siswa menyelesaikan materi.
- Query kurikulum, lesson, dan leaderboard dibatasi `school_id` siswa.
- Cooldown dan urutan petunjuk divalidasi di server, bukan hanya UI.
- RLS aktif tanpa policy publik; backend memakai service role dan menjadi satu-satunya jalur akses data.
- `SUPABASE_SERVICE_ROLE_KEY` dan `JWT_SECRET` hanya berada di environment server.

### 7.7 Materi Rangkuman (Tanpa Soal/Kunci)
- **Klasifikasi:** materi adalah Materi Rangkuman bila `problem_html` tidak memiliki konten nyata **dan** `answer_key` kosong setelah normalisasi. Tidak ada kolom penanda baru; klasifikasi diturunkan dengan aturan yang sama di validasi Go, detail siswa, tree siswa, dan editor Admin.
- **Konten kosong:** whitespace, `<p></p>`, `<p><br></p>`, dan `&nbsp;` dianggap kosong; teks, `<img>`, `.katex`, dan `data-latex` dianggap terisi. Helper Go dan frontend harus ekuivalen.
- **Aturan publish:** judul dan Penjelasan Materi wajib berisi konten; Soal dan Kunci harus sama-sama kosong (rangkuman) atau sama-sama terisi (materi soal). Pembahasan dan Petunjuk tidak memengaruhi validitas publish.
- **Poin rangkuman:** setiap Materi Rangkuman bernilai tepat **1 poin**, diberikan satu kali saat siswa pertama membuka materi. Petunjuk yang tersimpan pada rangkuman diabaikan untuk penilaian; `submit` dan `unlock-hint` ditolak untuk rangkuman.
- **Endpoint penyelesaian:** `POST /api/student/lessons/{id}/complete` hanya untuk siswa terautentikasi, materi published, dan sekolah yang sama. Endpoint menolak materi soal, bersifat idempoten untuk refresh/concurrency, dan mengembalikan `is_solved`, `is_summary`, `points_earned`, `awarded_points` (1 atau 0), serta `total_points` terbaru.
- **Penghitungan atomik:** baris unik `student_progress (user_id, lesson_id)` menjamin hanya satu request yang menambahkan `+1` ke `users.total_points`; request berikutnya mengembalikan poin yang sudah dipegang tanpa menambah total.
- **Histori:** snapshot `points_earned` materi soal yang sudah selesai tidak diubah. Jika Admin mengubah klasifikasi materi di kemudian hari, penyelesaian dan poin historis siswa tidak ditulis ulang.
- **GET bebas efek samping:** `GET /api/student/lessons/{id}` hanya membaca data karena juga dipakai prefetch TanStack Query; auto-complete dipicu POST dari tampilan siswa yang sudah termuat.
- **Field respons:** `GET lesson` dan `GET tree` mengekspos `is_summary` dan `point_value` (`1` untuk rangkuman, `null` untuk materi soal yang poinnya bergantung petunjuk), bersama `is_solved` yang sudah ada.

---

## 8. Rancangan Skema Database (PostgreSQL / Supabase)

Skema aktual merupakan gabungan tiga migrasi: `001_init.sql`, `002_curriculum.sql`, dan `003_sync_total_points.sql`.

> **Materi Rangkuman v3.3:** tidak memerlukan migrasi SQL baru. `lessons.problem_html` boleh `NULL`/kosong, `lessons.answer_key` sudah `NOT NULL DEFAULT ''`, dan `student_progress` sudah memiliki `UNIQUE (user_id, lesson_id)`, `is_solved`, `points_earned`, serta `solved_at`. Tidak ada file SQL yang perlu dijalankan manual untuk fitur ini.

### 8.1 Tabel Utama

```sql
-- Level 1: sekolah
CREATE TABLE schools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    description TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    order_index INT NOT NULL DEFAULT 0
);

-- Pengguna admin & siswa
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'student')),
    status VARCHAR(15) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    school_id UUID NULL REFERENCES schools(id) ON DELETE SET NULL,
    full_name VARCHAR(120) NULL,
    class VARCHAR(5) NULL CHECK (class IN ('X', 'XI')),
    avatar_url TEXT NULL,
    is_profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
    total_points INT NOT NULL DEFAULT 0 CHECK (total_points >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Level 2: bidang utama
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Level 3: sub-bidang
CREATE TABLE subcategories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Level 4: materi & soal
CREATE TABLE lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subcategory_id UUID NOT NULL REFERENCES subcategories(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Materi Baru (Draft)',
    status VARCHAR(15) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published')),
    order_index INT NOT NULL DEFAULT 0,
    content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    content_html TEXT NULL,
    problem_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    problem_html TEXT NULL,
    answer_key VARCHAR(100) NOT NULL DEFAULT '',
    explanation_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    explanation_html TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Petunjuk berurutan
CREATE TABLE lesson_hints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hint_order INT NOT NULL CHECK (hint_order >= 1),
    hint_text TEXT NOT NULL,
    UNIQUE (lesson_id, hint_order)
);

-- Progres, cooldown, dan snapshot poin siswa
CREATE TABLE student_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hints_opened INT NOT NULL DEFAULT 0 CHECK (hints_opened >= 0),
    attempt_count INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    last_wrong_attempt_at TIMESTAMPTZ NULL,
    is_solved BOOLEAN NOT NULL DEFAULT FALSE,
    points_earned INT NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    solved_at TIMESTAMPTZ NULL,
    UNIQUE (user_id, lesson_id)
);
```

### 8.2 Indeks, Trigger, dan Keamanan

- Trigger `set_updated_at()` memperbarui `updated_at` pada `users` dan `lessons`.
- Indeks penting:
  - `idx_users_leaderboard (school_id, total_points DESC, username ASC)` dengan predicate siswa approved dan profil lengkap.
  - `idx_users_school_status`, `idx_users_status`.
  - `idx_schools_order (order_index, name)`.
  - `idx_categories_school_order`, `idx_subcategories_category_order`.
  - `idx_lessons_published (subcategory_id, order_index)` untuk `status = 'published'`.
  - `idx_lessons_subcategory_status_order`.
  - `idx_student_progress_lesson`.
- Seluruh tabel utama mengaktifkan **RLS tanpa policy publik**; layanan Go memakai service role yang melewati RLS dan menegakkan otorisasi sendiri.
- Migrasi `003_sync_total_points.sql` melakukan backfill `users.total_points` dari `SUM(student_progress.points_earned)` agar data historis konsisten.
- Seed awal menyediakan akun admin default; password default wajib diganti setelah deployment.

---

## 9. Daftar Endpoint API Backend (Go)

Seluruh route berada di bawah `/api` dan didefinisikan di `api/index.go`.

### 9.1 Public
- `GET /api/schools/public` — daftar nama sekolah aktif untuk onboarding.
- `POST /api/auth/register` — registrasi siswa baru (`pending`).
- `POST /api/auth/login` — login Admin/Siswa; memblokir akun yang tidak aktif.

### 9.2 Terproteksi (semua role terautentikasi)
- `GET /api/auth/me` — data user aktif, sekolah, dan total poin.
- `POST /api/upload` — upload gambar (frontend mengirim `.webp`; backend menerima `webp`/`jpeg`/`png`/`gif`) ke bucket `avatars` atau `lesson-assets` sesuai input.

### 9.3 Student
- `POST /api/student/onboarding` — melengkapi profil pertama kali.
- `PUT /api/student/profile` — mengubah nama, kelas, dan avatar.
- `GET /api/student/leaderboard` — leaderboard sekolah sendiri.
- `GET /api/student/tree` — pohon kurikulum published + status belajar; tiap lesson memuat `is_summary`, `point_value`, dan `is_solved`.
- `GET /api/student/lessons/{id}` — detail materi/soal/petunjuk/cooldown/halaman tetangga; memuat `is_summary`, `point_value`, dan `is_solved`. Bebas efek samping (tidak auto-complete).
- `POST /api/student/lessons/{id}/unlock-hint` — membuka petunjuk berikutnya; menolak Materi Rangkuman (`409`).
- `POST /api/student/lessons/{id}/submit` — mengirim jawaban dengan validasi cooldown dan snapshot poin; menolak Materi Rangkuman (`409`).
- `POST /api/student/lessons/{id}/complete` — menyelesaikan Materi Rangkuman satu kali dan memberi 1 poin; idempoten untuk refresh/concurrency, menolak materi soal (`409`), dan mengembalikan `is_solved`, `is_summary`, `points_earned`, `awarded_points`, serta `total_points` terbaru.

### 9.4 Admin
- **Siswa:**
  - `GET /api/admin/students`
  - `PATCH /api/admin/students/{id}/status`
  - `PATCH /api/admin/students/{id}/school`
  - `PATCH /api/admin/students/{id}/credentials`
- **Sekolah:**
  - `GET / POST /api/admin/schools`
  - `PUT / DELETE /api/admin/schools/{id}`
  - `PATCH /api/admin/schools/reorder`
- **Bidang Utama:**
  - `GET / POST /api/admin/categories`
  - `PUT / DELETE /api/admin/categories/{id}`
  - `PATCH /api/admin/categories/reorder`
- **Sub-Bidang:**
  - `GET / POST /api/admin/subcategories`
  - `PUT / DELETE /api/admin/subcategories/{id}`
  - `PATCH /api/admin/subcategories/reorder`
- **Materi:**
  - `GET / POST /api/admin/lessons`
  - `GET / PUT / DELETE /api/admin/lessons/{id}`
  - `PATCH /api/admin/lessons/reorder`
  - `PATCH /api/admin/lessons/{id}/autosave`
- **Duplikasi:**
  - `POST /api/admin/duplicate` — deep copy bidang, sub-bidang, atau materi lintas sekolah.

---

## 10. Deployment & Konfigurasi Operasional

- **Vercel:** `vercel.json` menetapkan region `sin1` untuk frontend dan function `api/index.go`, serta rewrite `/api/(.*)` ke `/api/index.go`.
- **Supabase:** region `ap-southeast-1`; migrasi dijalankan berurutan `001` → `002` → `003`.
- **Storage:** bucket publik `avatars` dan `lesson-assets` dengan batas file 1 MB.
- **Environment variables server:**
  - `DATABASE_URL` — connection string Supavisor Transaction Pooler port `6543`.
  - `SUPABASE_URL`.
  - `SUPABASE_SERVICE_ROLE_KEY` — server-only.
  - `JWT_SECRET` — minimal 16 karakter.
- **Development lokal:**
  - `npm run dev:api` menjalankan Go API (default port `8080`).
  - `npm run dev` menjalankan Next.js; rewrite `/api/*` aktif hanya saat development.
- Tidak ada variabel `NEXT_PUBLIC_*` yang diperlukan; service role key dan JWT secret tidak boleh diekspos ke klien.
- Segmen privat memakai `export const instant = false` sesuai aturan Next.js 16 di proyek ini.

---

## 11. Planned / Backlog

| Item | Status | Keterangan |
| :--- | :--- | :--- |
| Migrasi `/pending` dan `/suspended` ke `.auth-theme` | **Planned** | Saat ini masih memakai `AuthShell` lama bergaya terang. |
| Dashboard monitoring Admin | **Planned** | Menampilkan progres pengerjaan, jumlah percobaan jawaban, dan agregasi poin siswa. |
| Otomatisasi keep-alive Supabase Free Tier | **Ops Recommendation** | Dapat dilakukan dengan ping/query ringan terjadwal atau penggunaan rutin; bukan fitur aplikasi. |

**Catatan:** redesign `/student/leaderboard` (podium `2–1–3` terbuka + tabel 5 kolom mulai `#4`) **tidak lagi berada di backlog** karena sudah diimplementasikan.

---

## 12. Kriteria Keberhasilan & Checklist Uji

### 12.1 Kriteria Utama
1. **Siklus Hidup Akun & Isolasi Sekolah:** siswa baru tertahan `pending`; akun `suspended` tidak bisa login dan tidak muncul di leaderboard; siswa hanya mengakses kurikulum dan leaderboard sekolahnya; Admin dapat mengoreksi sekolah, username, dan password siswa.
2. **Validasi OSN, Cooldown & Snapshot Poin:** jawaban dinormalisasi kapital tanpa spasi; jawaban salah memicu cooldown 5 detik; petunjuk wajib berurutan; poin tersimpan permanen sebagai snapshot.
3. **Produktivitas Admin:** empat editor Tiptap berfungsi, auto-convert LaTeX paste berjalan aman, auto-save draft 3 detik berjalan untuk draft, dan duplikasi lintas sekolah tersedia.
4. **Kecepatan & Kenyamanan Siswa:** navigasi materi terasa instan dengan prefetching dan KaTeX statis; split-screen desktop dan sticky tab switcher mobile berjalan.
5. **Konsistensi Tema:** Dark/Light berjalan penuh di area Siswa dan Admin, mengikuti `prefers-color-scheme` saat belum ada pilihan manual, dan tidak bocor antar-area.
6. **Materi Rangkuman & Dual Panel Siswa:** materi tanpa Soal/Kunci dapat dipublikasikan, tampil layar penuh tanpa panel Soal, otomatis selesai dengan +1 poin tepat sekali, dan materi soal memakai panel Hide & View desktop yang mempertahankan state Soal saat disembunyikan.

### 12.2 Checklist Verifikasi Ringkas
- [ ] Tema Siswa dan Admin berpindah Dark/Light, tersimpan di key masing-masing, dan tetap benar setelah refresh tanpa flash.
- [ ] Saat `localStorage` kosong, kedua area mengikuti `prefers-color-scheme`.
- [ ] `/login` dan `/register` mengikuti mode sistem tanpa toggle dan tanpa menulis `localStorage`.
- [ ] Sidebar Siswa/Admin tetap sticky saat scroll, tidak lag, mode Hide/View tersimpan, dan drawer mobile berfungsi.
- [ ] Urutan footer sidebar: Dark/Light → Hide/View → Keluar.
- [ ] Di editor Admin, `/admin/lessons/[id]/edit` otomatis menciutkan sidebar tanpa mengubah preferensi halaman Admin lain.
- [ ] `/student/learn` menampilkan hero dan pohon kurikulum; collapse Bidang/Sub-Bidang independen dan tersimpan per user.
- [ ] `/student/learn/[lessonId]` menampilkan panel Hide & View desktop (default hanya Materi, strip vertikal untuk panel tertutup, minimal satu panel terbuka), tab sticky di mobile, lightbox gambar, tabel scroll horizontal, dan cooldown 5 detik.
- [ ] Materi Rangkuman tidak menampilkan panel/tab Soal, memakai Materi lebar penuh dengan Prev/Next dan pill `Selesai · 1 poin`; auto-complete POST hanya sekali pada Strict Mode/refresh, menginvalidasi detail/tree/leaderboard/profil, dan error jaringan menampilkan notice ringan dengan retry.
- [ ] Menyembunyikan panel Soal tidak me-unmount input/hints/cooldown; panel tersembunyi memiliki `inert` dan `aria-hidden`, dan state panel kembali ke default saat berpindah `lessonId` tanpa `localStorage`.
- [ ] Publish materi ditolak bila Penjelasan Materi kosong atau Soal/Kunci tidak berpasangan dengan pesan yang ditentukan; draft tetap dapat disimpan parsial. Rangkuman valid dengan Soal/Kunci sama-sama kosong.
- [ ] `POST /api/student/lessons/{id}/complete` idempoten (refresh/concurrency tidak menambah poin dua kali), menolak materi soal, dan `submit`/`unlock-hint` menolak rangkuman; `GET lesson` tidak mengubah progres.
- [ ] Panel Kunci Jawaban Admin selalu terbuka dan menampilkan info Materi Rangkuman saat Soal/Kunci kosong; hanya Judul dan Penjelasan Materi bertanda `*`; error validasi tidak membuka accordion.
- [ ] `/student/leaderboard` menampilkan podium `2–1–3` tanpa kartu pembungkus dan tabel 5 kolom mulai `#4`; placeholder `< 3` siswa dan empty state tabel tampil.
- [ ] Auto-convert LaTeX on paste mengonversi delimiter yang didukung, melewati blok kode, mempertahankan HTML/gambar, dan mendukung undo.
- [ ] Auto-save draft berjalan setelah 3 detik tanpa menimpa materi published.
- [ ] `/admin/lessons/[id]/edit` membuka keempat editor dalam kondisi tertutup, tombol `Buka Semua`/`Tutup Semua` berfungsi, state collapse tidak tersimpan setelah reload, dan header kartu tidak menampilkan badge `Terisi`/`Kosong`.
- [ ] Setelah panel editor terbuka dan animasi selesai, sticky toolbar Tiptap serta kontrol tabel berfungsi saat scroll, popup MathLive tampil utuh, dan auto-save draft/Ctrl+Z/paste LaTeX tidak mengalami regresi; panel `Kunci Jawaban` tetap selalu terbuka dan error validasi tidak membuka panel secara otomatis.
- [ ] Cuaca Open-Meteo tampil, memakai lokasi browser, fallback ke Semarang saat geolocation gagal, dan cache `sessionStorage` bekerja.
- [ ] Tambah materi lewat **`Simpan`** maupun tombol **`Enter`** menyimpan `Draft`, tetap di `/admin/curriculum`, dan tidak mereset seleksi `Sekolah` / `Bidang Utama` / `Sub-Bidang`.
- [ ] Tambah beberapa materi beruntun lewat **`Tambah Lagi`**: modal tetap terbuka, input judul bersih, fokus kembali ke input judul, dan semua item masuk ke daftar materi aktif.
- [ ] Tambah materi lewat **`Edit Isi`** menyimpan `Draft` lalu mengarahkan ke `/admin/lessons/[id]/edit` milik materi yang baru dibuat.
- [ ] Notifikasi sukses pembuatan materi hanya berupa teks biasa tanpa tautan atau tombol `Buka Editor`.
- [ ] Aksi **Duplikat** materi tetap berada di `/admin/curriculum` dan memperbarui daftar materi tanpa mereset seleksi kolom kiri.
- [ ] `/pending` dan `/suspended` masih berfungsi sebagai halaman legacy dan tidak diklaim sudah memakai `.auth-theme`.
- [ ] Tidak ada import `mathlive` yang bocor ke bundle `/student/*`.
- [ ] `export const instant = false` tetap ada pada segmen privat.
- [ ] Tidak ada `transition-all`, `background-attachment: fixed`, atau `backdrop-blur` bersarang pada komponen baru.
- [ ] `npm run build` selesai bersih tanpa error TypeScript, ESLint, maupun build.
