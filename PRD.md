# Product Requirements Document (PRD)

## Platform LMS Persiapan OSN Informatika (Terinspirasi TLX TOKI)

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | OSN Informatika LMS *(Nama dapat disesuaikan)* |
| **Versi Dokumen** | 3.0 (Production-Ready & Performance-Optimized) |
| **Tanggal** | 15 Desember 2026 |
| **Target Pengguna** | Tentor/Guru Pembina OSN (Admin) & Siswa Bimbingan OSN (User) |
| **Tech Stack** | Next.js (Frontend), Go/Golang (Backend API), PostgreSQL & Storage (Supabase), Deployment (Vercel) |
| **Target Region** | Singapore (`ap-southeast-1` / Vercel `sin1`) untuk latensi minimal |

---

## 1. Ringkasan Eksekutif & Tujuan Produk

### 1.1 Latar Belakang
Pembelajaran Olimpiade Sains Nasional (OSN) bidang Informatika membutuhkan struktur materi yang sistematis—mulai dari pemrograman dasar, logika, matematika diskrit, hingga algoritma tingkat lanjut—serta sarana latihan soal interaktif dengan dukungan penulisan notasi matematika kompleks dan ilustrasi graf/geometri. Selain itu, tentor yang mengajar di beberapa sekolah memerlukan manajemen kurikulum yang terpisah untuk masing-masing sekolah, efisiensi dalam menduplikasi materi antar sekolah, serta waktu muat (*loading*) aplikasi yang instan bagi siswa.

### 1.2 Tujuan Produk
1. Menyediakan platform *Learning Management System* (LMS) terstruktur dengan konsep navigasi mirip **TLX TOKI** yang disesuaikan untuk kebutuhan bimbingan belajar privat/sekolah.
2. Memungkinkan Admin (Tentor) mengelola kurikulum *multi-sekolah* secara dinamis (CRUD, status *Draft/Published* dengan *auto-save*, serta duplikasi lintas sekolah).
3. Menyediakan pengalaman belajar *split-screen* (desktop) dan *tab-switcher* (mobile) dengan sistem petunjuk (*hints*) berurutan, evaluasi jawaban singkat ala OSN dengan proteksi anti-tebak (*cooldown*), serta *snapshot* poin permanen.
4. Membangun atmosfer kompetitif yang sehat melalui papan peringkat (*Leaderboard*) terisolasi per sekolah.
5. Menjaga eksklusivitas dan siklus hidup akun siswa melalui status `pending`, `approved`, `rejected`, hingga `suspended` (untuk alumni atau siswa nonaktif).

---

## 2. Arsitektur Teknologi, Performa & Infrastruktur

| Komponen | Teknologi | Peran & Optimasi Performa |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router, TypeScript, Tailwind CSS) + TanStack Query | Antarmuka pengguna responsif dengan *background prefetching* untuk materi `Next` dan `Prev` agar perpindahan halaman instan tanpa layar *loading*. |
| **Editor & Math Engine** | Tiptap + MathLive (Admin Only) + KaTeX Statis (Siswa) | **MathLive** dimuat dinamis (`next/dynamic`, `ssr: false`) hanya di halaman Admin. Halaman siswa merender HTML **KaTeX statis** yang sudah dikompilasi saat penyimpanan sehingga ringan di browser siswa. |
| **Image Compression** | `browser-image-compression` | Kompresi otomatis gambar di browser ke format `.webp` sebelum diunggah agar lolos batas payload Vercel (`4.5 MB`) dan hemat kuota storage. |
| **Backend API** | Go (Golang - Gin / Chi) | *Serverless Functions* di Vercel (`/api/*`) yang dikompilasi dengan flag `-ldflags="-s -w"` untuk memperkecil ukuran *binary* (~30%) dan mempercepat *cold start*. |
| **Database** | PostgreSQL (Supabase) | Penyimpanan data relasional menggunakan koneksi **Supavisor Connection Pooler (port `6543`)** dengan driver `pgx` agar koneksi cepat dan tidak antre. |
| **Object Storage** | Supabase Storage | Menyimpan aset gambar materi/soal (`lesson-assets`) dan foto profil siswa (`avatars`) dengan CDN bawaan. |
| **Hosting & Region** | Vercel (`sin1`) & Supabase (`ap-southeast-1`) | Seluruh layanan disamakan di region **Singapore** untuk memangkas latensi jaringan ke level milidetik. |

---

## 3. Peran Pengguna (*User Roles*) & Hak Akses

### 3.1 Admin (Tentor / Guru)
* **Autentikasi:** Login menggunakan `username` dan `password`.
* **Manajemen Siklus Hidup Akun Siswa:**
  * Melihat daftar siswa pendaftar baru (`pending`), siswa aktif (`approved`), maupun siswa nonaktif (`suspended`).
  * Menyetujui (*Accept*) atau menolak (`rejected`) akun siswa baru.
  * Mengubah status akun siswa aktif menjadi **`suspended`** (misalnya untuk alumni yang sudah lulus atau murid yang berhenti les) sehingga tidak bisa lagi login maupun muncul di *leaderboard* aktif, tanpa menghapus riwayat nilai mereka.
  * Mengubah `username`, me-reset `password`, serta **mengedit sekolah asal (`school_id`)** siswa apabila siswa salah memilih sekolah saat *onboarding*.
* **Manajemen Kurikulum (Full CRUD + Auto-Save Draft + Duplikasi Lintas Sekolah):**
  * Membuat, mengedit, dan menghapus **Folder Sekolah** (Level 1), **Folder Bidang Utama** (Level 2), **Folder Sub-Bidang** (Level 3), dan **Unit Pembelajaran** (Level 4).
  * Mengelola status materi (**`Draft`** vs **`Published`**) lengkap dengan fitur **Auto-Save Draft** berkala.
  * **Fitur Duplikat / Salin Lintas Sekolah:** Menyalin Folder Bidang, Sub-Bidang, atau satuan Materi beserta seluruh rumus KaTeX, gambar, petunjuk, kunci jawaban, dan pembahasan dari satu sekolah ke sekolah lain.
* **Monitoring:** Melihat progres pengerjaan, jumlah percobaan jawab, dan total akumulasi poin seluruh siswa per sekolah/kelas.

### 3.2 User (Siswa)
* **Registrasi & Login:**
  * Mendaftar mandiri menggunakan `username` dan `password`.
  * Setelah registrasi, akun berstatus `pending` dan **tidak dapat mengakses materi** sebelum disetujui Admin.
  * Jika akun diubah statusnya menjadi `suspended` oleh Admin, akses login otomatis ditolak dengan pesan pemberitahuan.
* **Onboarding & Manajemen Profil:**
  * Setelah di-*accept* dan login pertama kali, siswa wajib melengkapi profil: **Nama Lengkap**, **Asal Sekolah** (memilih dari daftar Folder Sekolah aktif yang dibuat Admin), **Kelas (`X` atau `XI`)**, dan **Foto Profil (opsional)**.
  * **Penguncian Sekolah oleh Siswa:** Setelah profil disimpan, siswa terkunci hanya pada **1 sekolah** yang dipilih (tidak dapat melihat materi maupun *leaderboard* sekolah lain). Siswa tidak bisa mengubah sekolahnya sendiri; hanya Admin yang berwenang mengubahnya jika terjadi kesalahan input.
  * Di halaman profil, siswa hanya dapat mengedit Nama Lengkap, Kelas, dan Foto Profil. Kolom `username`, `password`, dan `Sekolah` terkunci bagi siswa.
* **Aktivitas Belajar & Kompetisi:**
  * Mengakses hierarki kurikulum berstatus `Published` sesuai sekolahnya.
  * Membaca materi, membuka petunjuk (*hints*) secara berurutan, mengerjakan soal isian singkat ala OSN, melihat pembahasan setelah menjawab benar, dan memantau peringkat di **Leaderboard Sekolah**.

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

## 5. Spesifikasi Fungsional Mendetail

### 5.1 Alur Autentikasi, Approval, Onboarding & Suspend
1. **Registrasi:** Siswa mengisi form `username`, `password`, dan `konfirmasi password`. Sistem menyimpan akun dengan `role = 'student'` dan `status = 'pending'`.
2. **Penahanan Akses (`pending` / `suspended`):**
   * Jika status `pending`: *"Akun Anda sedang menunggu persetujuan dari Guru/Tentor."*
   * Jika status `suspended`: *"Akun Anda sedang dinonaktifkan (Alumni/Nonaktif). Hubungi Guru/Tentor untuk informasi lebih lanjut."*
3. **Approval Admin:** Admin menekan tombol **Accept** pada tab *Manajemen Siswa*, mengubah status menjadi `approved`.
4. **Onboarding Profil:** Saat login pertama kali (`is_profile_completed = false`), siswa diarahkan ke `/profile/setup` untuk mengisi **Nama Lengkap**, memilih **Sekolah**, memilih **Kelas (`X` atau `XI`)**, dan **Foto Profil (opsional)**. Setelah disimpan, `school_id` terkunci bagi siswa.

### 5.2 Pembuatan Materi, Status Draft/Published & Auto-Save (Admin)
Pada form pembuatan/edit **Unit Pembelajaran** (Level 4), Admin mengelola komponen berikut:
1. **Status Publikasi (`Draft` vs `Published`):**
   * **`Draft`:** Materi hanya terlihat oleh Admin. Siswa tidak dapat melihat maupun mengakses materi berstatus `Draft`.
   * **`Published`:** Materi siap dipelajari dan muncul pada pohon kurikulum siswa di sekolah terkait.
2. **Fitur Simpan Draft Otomatis (*Auto-Save Draft*):**
   * Saat Admin sedang mengetik materi/soal baru atau mengedit materi yang masih berstatus `Draft`, sistem otomatis menyimpan perubahan setiap **10 detik** setelah Admin berhenti mengetik (*debounced auto-save*) ke database dengan status `Draft`.
   * Indikator status di pojok editor menampilkan waktu simpan terakhir (misal: *"Draft tersimpan otomatis pukul 14:32"*), sehingga Admin bisa menutup browser kapan saja dan melanjutkannya keesokan hari tanpa kehilangan progres penulisan rumus atau gambar.
3. **Komponen Konten:**
   * **Judul Materi & Urutan (`order_index`)**.
   * **Penjelasan Materi (*Tiptap + MathLive + Image*):** Saat disimpan, rumus matematika juga dirender menjadi HTML KaTeX statis agar ringan dimuat di halaman siswa.
   * **Pertanyaan / Soal Latihan (*Tiptap + MathLive + Image*)**.
   * **Kunci Jawaban (Format OSN Isian Singkat):** Angka saja (contoh: `42`, `-15`) atau **HURUF KAPITAL TANPA SPASI** (contoh: `YA`, `TIDAK`).
   * **Daftar Petunjuk (*Sequential Hints*):** Kalimat biasa berurutan dari Petunjuk 1 hingga $N$. Kalkulator *real-time* menampilkan **Total Poin Maksimal** (`1 + jumlah_petunjuk`).
   * **Pembahasan Cara Pengerjaan (*Tiptap + MathLive + Image*)**.
4. **Fitur Duplikat / Salin Lintas Sekolah:**
   * Admin dapat menyalin **Bidang Utama**, **Sub-Bidang**, maupun **Unit Materi** ke sekolah lain (*deep copy*). Materi hasil duplikasi dapat langsung diset ke `Published` atau `Draft` sesuai pilihan Admin saat menyalin.

### 5.3 Sistem Penilaian, Petunjuk Berurutan, Cooldown & Snapshot Poin
* **Aturan Format Jawaban Siswa:**
  * Input jawaban siswa otomatis menghapus spasi dan mengubah huruf kecil ke **HURUF KAPITAL** (`UPPERCASE`), dilengkapi keterangan: *"Masukkan jawaban akhir berupa angka saja atau huruf kapital tanpa spasi (contoh: 128 atau YA)."*
* **Jeda Anti-Tebak (*Submission Cooldown* 4 Detik):**
  * Untuk mencegah siswa menebak-nebak jawaban isian singkat secara membabi buta (seperti spamming `YA` lalu `TIDAK`), setiap kali siswa mengirimkan jawaban yang **Salah**, sistem memberlakukan **jeda (*cooldown*) selama 4 detik** sebelum tombol *Submit* aktif kembali (baik di UI tombol dengan hitung mundur maupun divalidasi di backend Go berdasarkan `last_attempt_at`).
  * Jumlah percobaan pengiriman jawaban (`attempt_count`) dicatat untuk bahan evaluasi Admin.
* **Aturan Membuka Petunjuk (Wajib Berurutan):**
  * Siswa hanya dapat membuka petunjuk secara urut: **Petunjuk 1** $\rightarrow$ **Petunjuk 2** $\rightarrow \dots \rightarrow$ **Petunjuk** $N$.
  * Status `hints_opened` disimpan permanen di database (`student_progress`).
* **Perhitungan & *Snapshot* Poin Permanen:**
  * Rumus poin saat siswa menjawab benar:
    $$\text{Poin Didapat} = \max\Big(1,\; (1 + N_{\text{total\_petunjuk}}) - N_{\text{petunjuk\_dibuka}}\Big)$$
  * **Snapshot Nilai (`points_earned`):** Tepat saat siswa menjawab benar pertama kali (`is_solved` berubah menjadi `true`), nilai `points_earned` disimpan sebagai angka tetap di kolom `student_progress.points_earned` dan langsung ditambahkan ke `users.total_points`. Apabila di kemudian hari Admin menambah atau mengurangi jumlah petunjuk pada materi tersebut, skor historis siswa yang sudah menyelesaikan soal **tidak akan berubah atau rusak**.

### 5.4 Antarmuka Halaman Belajar Siswa (*Split-Screen* & *Mobile Tab Switcher*)
* **Tampilan Desktop ($\ge 1024\text{px}$) — *Split-Screen*:**
  * **Panel Kiri:** Menampilkan **Penjelasan Materi** (menggunakan renderer **KaTeX statis** yang ringan, blok kode C++, dan gambar dengan fitur klik-*zoom*). Setelah siswa menjawab benar, **Kunci Jawaban Resmi** dan **Pembahasan Cara Pengerjaan** muncul secara otomatis di bagian bawah Panel Kiri.
  * **Panel Kanan:** Menampilkan indikator **Potensi Poin**, **Soal Latihan**, daftar tombol **Petunjuk Berurutan**, kolom jawaban OSN, tombol **Submit** (dengan hitung mundur *cooldown* 4 detik jika salah), serta tombol navigasi **`< Prev`** dan **`Next >`**.
* **Tampilan Mobile / Tablet ($< 1024\text{px}$) — *Sticky Tab Switcher*:**
  * Agar konten dan rumus matematika tetap nyaman dibaca di layar smartphone, antarmuka otomatis berubah menjadi dua tab menempel (*sticky*) di bagian atas layar: **`[ 📖 Materi & Pembahasan ]`** dan **`[ ✍️ Soal & Jawab ]`** (disertai badge indikator status selesai/poin).
* **Navigasi Bebas & *Background Prefetching*:**
  * Siswa bebas menekan tombol **`< Prev`** atau **`Next >`** kapan saja meskipun belum menjawab soal pada materi aktif.
  * Frontend melakukan *prefetch* data materi `Next` dan `Prev` di latar belakang saat siswa sedang membaca materi saat ini sehingga perpindahan antar materi berlangsung instan.

### 5.5 Papan Peringkat (*Leaderboard*) per Sekolah
* **Isolasi Lingkup Sekolah & Status Aktif:** Hanya menampilkan siswa yang berada pada **`school_id` yang sama**, berstatus **`approved`** (siswa `suspended` otomatis disembunyikan dari papan peringkat aktif), dan sudah melengkapi profil (`is_profile_completed = true`).
* **Aturan Pengurutan (*Tie-Breaker*):**
  1. **`total_points` tertinggi ke terendah (`DESC`)**.
  2. Jika memiliki jumlah poin yang sama, diurutkan berdasarkan **urutan abjad `username` dari A ke Z (`ASC`)**.

### 5.6 Upload & Kompresi Gambar Client-Side
* Mendukung klik tombol upload, *Drag-and-Drop*, dan *Paste* langsung (`Ctrl+V` / `Cmd+V`) di editor Tiptap Admin.
* Seluruh gambar dikompresi otomatis di browser menggunakan `browser-image-compression` sebelum dikirim ke backend Go:
  * **Foto Profil (`avatar`):** Maksimal `150 KB`, dimensi maksimal `400px`, format `image/webp`.
  * **Gambar Materi/Soal/Pembahasan (`lesson`):** Maksimal `400 KB`, dimensi maksimal `1440px`, format `image/webp`.

---

## 6. Spesifikasi Keamanan & Optimasi Performa

1. **Proteksi Kunci Jawaban & Materi Draft:**
   * Siswa tidak dapat mengakses materi berstatus `Draft` meskipun mengetahui UUID materinya.
   * Endpoint `GET /api/lessons/:id` untuk siswa tidak mengirimkan `correct_answer` dan `explanation_content` selama `is_solved = false`.
2. **Endpoint Navigasi Menu Super Ringan:**
   * Endpoint `GET /api/curriculum` hanya mengembalikan metadata ringan (`id`, `title`, `order_index`, `is_solved`) khusus untuk materi `Published` di sekolah siswa. Konten HTML/JSON materi hanya diambil saat materi dibuka atau di-*prefetch*.
3. **Validasi Cooldown & Urutan Petunjuk di Server:**
   * Backend Go mengecek selisih `NOW() - last_attempt_at >= 4 seconds` sebelum memproses jawaban baru, serta memvalidasi `hint_order == hints_opened + 1`.
4. **Isolasi Akses Sekolah & Status Akun:**
   * Middleware autentikasi Go memverifikasi bahwa akun siswa masih berstatus `approved` (bukan `suspended`) dan membatasi seluruh *query* kurikulum serta *leaderboard* berdasarkan `school_id` milik siswa.

---

## 7. Rancangan Skema Database (PostgreSQL / Supabase)

```sql
-- 1. Level 1: Folder Sekolah
CREATE TABLE schools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Pengguna (Admin & Siswa)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'student')),
    status VARCHAR(15) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    school_id UUID NULL REFERENCES schools(id) ON DELETE SET NULL,
    full_name VARCHAR(120) NULL,
    grade VARCHAR(5) NULL CHECK (grade IN ('X', 'XI')),
    avatar_url TEXT NULL,
    is_profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
    total_points INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks untuk mempercepat query Leaderboard per sekolah (hanya siswa approved)
CREATE INDEX idx_users_leaderboard ON users (school_id, total_points DESC, username ASC)
WHERE role = 'student' AND status = 'approved' AND is_profile_completed = TRUE;

-- 3. Level 2: Folder Bidang Utama
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Level 3: Folder Sub-Bidang
CREATE TABLE subcategories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    order_index INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Level 4: Materi & Soal Latihan (Mendukung Draft/Published & Auto-Save)
CREATE TABLE lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subcategory_id UUID NOT NULL REFERENCES subcategories(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Materi Baru (Draft)',
    status VARCHAR(15) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    order_index INT NOT NULL DEFAULT 0,
    material_content JSONB NOT NULL DEFAULT '{}'::jsonb,
    material_html_rendered TEXT NULL,     -- Hasil render KaTeX statis agar load cepat di siswa
    question_content JSONB NOT NULL DEFAULT '{}'::jsonb,
    question_html_rendered TEXT NULL,     -- Hasil render KaTeX statis untuk soal
    correct_answer VARCHAR(100) NOT NULL DEFAULT '',
    explanation_content JSONB NOT NULL DEFAULT '{}'::jsonb,
    explanation_html_rendered TEXT NULL,  -- Hasil render KaTeX statis untuk pembahasan
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks untuk mempercepat query kurikulum Published siswa
CREATE INDEX idx_lessons_published ON lessons (subcategory_id, order_index ASC)
WHERE status = 'published';

-- 6. Daftar Petunjuk Berurutan (Sequential Hints) per Materi
CREATE TABLE lesson_hints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hint_order INT NOT NULL, -- 1, 2, 3, ...
    hint_text TEXT NOT NULL,
    UNIQUE(lesson_id, hint_order)
);

-- 7. Progres Belajar, Cooldown & Snapshot Poin Siswa per Materi
CREATE TABLE student_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    hints_opened INT NOT NULL DEFAULT 0,
    attempt_count INT NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ NULL,      -- Untuk validasi jeda cooldown 4 detik
    is_solved BOOLEAN NOT NULL DEFAULT FALSE,
    points_earned INT NOT NULL DEFAULT 0, -- Snapshot poin permanen saat berhasil menjawab
    solved_at TIMESTAMPTZ NULL,
    UNIQUE(user_id, lesson_id)
);
```

---

## 8. Daftar Endpoint API Backend (Go)

### 8.1 Autentikasi, Onboarding & Profil
* `POST /api/auth/register` — Registrasi akun siswa baru (`username`, `password`, default status `pending`).
* `POST /api/auth/login` — Login Admin & Siswa (memblokir status `pending`, `rejected`, dan `suspended`).
* `GET /api/schools/public` — Mengambil daftar nama sekolah aktif untuk pilihan dropdown saat *onboarding* profil.
* `GET /api/me` — Mengambil data pengguna aktif, detail sekolah, dan total poin.
* `POST /api/me/setup-profile` — Melengkapi profil pertama kali (Nama Lengkap, pilihan `school_id`, Kelas `X`/`XI`, dan Foto Profil opsional).
* `PUT /api/me/profile` — Mengedit Nama Lengkap, Kelas (`X`/`XI`), dan URL Foto Profil siswa (`school_id`, `username`, dan `password` terkunci bagi siswa).

### 8.2 Manajemen Siswa oleh Admin
* `GET /api/admin/students?status=pending|approved|suspended` — Melihat daftar siswa berdasarkan status dan sekolahnya.
* `PATCH /api/admin/students/:id/status` — Mengubah status siswa (`approved`, `rejected`, atau `suspended` untuk alumni/nonaktif).
* `PATCH /api/admin/students/:id/account` — Mengubah `username`, me-reset `password`, atau mengedit sekolah asal (`school_id`) siswa.

### 8.3 Manajemen Kurikulum, Auto-Save Draft & Duplikasi (Admin)
* `GET / POST / PUT / DELETE /api/admin/schools` — Kelola Folder Sekolah.
* `GET / POST / PUT / DELETE /api/admin/categories` — Kelola Folder Bidang Utama.
* `GET / POST / PUT / DELETE /api/admin/subcategories` — Kelola Folder Sub-Bidang.
* `GET / POST / PUT / DELETE /api/admin/lessons` — Kelola Materi (mendukung status `draft`/`published` serta menyimpan hasil render HTML KaTeX statis).
* `PATCH /api/admin/lessons/:id/autosave` — Endpoint ringan khusus penyimpanan otomatis (`auto-save`) draft materi secara berkala saat Admin mengetik.
* `POST /api/admin/duplicate` — Menyalin (*deep copy*) Bidang, Sub-Bidang, atau Materi dari satu sekolah ke sekolah tujuan.

### 8.4 Pembelajaran Siswa & Leaderboard
* `GET /api/curriculum` — Endpoint super ringan untuk pohon direktori (Bidang $\rightarrow$ Sub-Bidang $\rightarrow$ Daftar Materi `published` + status `is_solved`) sesuai `school_id` siswa.
* `GET /api/lessons/:id` — Mengambil detail materi (HTML KaTeX statis), soal, petunjuk yang sudah terbuka, jumlah total petunjuk, sisa waktu *cooldown* (jika ada), serta ID materi `prev` dan `next` untuk *prefetching*.
* `POST /api/lessons/:id/unlock-hint` — Membuka petunjuk berikutnya secara berurutan (`hints_opened + 1`).
* `POST /api/lessons/:id/submit` — Mengecek jeda *cooldown* 4 detik, menormalisasi jawaban (hapus spasi + `UPPERCASE`), memvalidasi jawaban, menyimpan *snapshot* `points_earned` jika benar, serta mengembalikan `correct_answer` dan `explanation_html_rendered`.
* `GET /api/leaderboard` — Mengambil daftar peringkat siswa aktif (`approved`) pada `school_id` yang sama, diurutkan berdasarkan `total_points DESC, username ASC`.

### 8.5 Upload Media
* `POST /api/upload/avatar` — Menerima file `.webp` terkompresi dari siswa dan mengunggah ke Supabase Storage bucket `avatars`.
* `POST /api/admin/upload/lesson-asset` — Menerima file `.webp` terkompresi dari editor Tiptap Admin dan mengunggah ke Supabase Storage bucket `lesson-assets`.

---

## 9. Kriteria Keberhasilan (*Acceptance Criteria*)
1. **Siklus Hidup Akun & Isolasi Sekolah:** Siswa baru tertahan di status `pending` hingga di-*accept*; siswa `suspended` tidak dapat masuk maupun muncul di *leaderboard*; siswa hanya bisa mengakses kurikulum `published` dan *leaderboard* di 1 sekolahnya sendiri, sementara Admin dapat mengoreksi sekolah siswa jika salah pilih.
2. **Validasi OSN, Cooldown & Snapshot Poin:** Input jawaban otomatis kapital tanpa spasi; jawaban salah memicu jeda 4 detik; petunjuk wajib dibuka berurutan (`1 -> 2 -> 3`); dan poin yang didapat saat benar tersimpan permanen sebagai *snapshot* sehingga kebal terhadap perubahan jumlah petunjuk di masa depan.
3. **Produktivitas Admin (Auto-Save & Duplikasi):** Admin dapat menyusun materi dengan *auto-save draft* berkala dan menyalin seluruh folder Bidang/Sub-Bidang/Materi lintas sekolah.
4. **Kecepatan Muat & Responsivitas:** Perpindahan antar materi `Next`/`Prev` terasa instan berkat *prefetching* dan penggunaan KaTeX statis di sisi siswa; tampilan otomatis beralih dari *split-screen* (desktop) menjadi *sticky tab switcher* (mobile).