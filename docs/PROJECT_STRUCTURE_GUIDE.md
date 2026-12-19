# Panduan Struktur Project — Studio Craft

Dokumen ini disusun dari hasil pembacaan langsung seluruh source code project (bukan tebakan dari nama file). Tujuannya: agar kamu bisa **menjelaskan fungsi setiap folder dan file** saat ditanya, dan lebih penting lagi, **memahami bagaimana semuanya saling terhubung**.

> Catatan metode: semua yang tertulis di sini dibaca dari kode asli. File yang fungsinya tidak bisa dipastikan 100% diberi tanda **[batasan]** beserta penjelasan keterbatasannya.

---

## 1. Gambaran Umum Project

### Apa itu Studio Craft?

Studio Craft adalah **website pre-order produk handmade** (gelang, strap phone, keychain) yang bisa dirangkai sendiri oleh pelanggan. Pelanggan memilih jenis produk, memilih ukuran, lalu "merangkai" manik-manik (termasuk manik huruf untuk nama) lewat visual builder di browser, kemudian memesan, membayar (QRIS atau tunai/COD), dan admin memverifikasi pembayaran lalu mengelola status produksi pesanan.

### Teknologi yang dipakai

| Teknologi | Versi | Perannya |
|---|---|---|
| Next.js | 16.4.5 (App Router) | Framework utama: frontend DAN backend dalam satu project |
| React | 19.3.0 | Library UI |
| TypeScript | 5 | Bahasa pemrograman (semua kode ber-tipe) |
| Tailwind CSS | 4 (via `@tailwindcss/turbopack`) | Styling (CSS utility) |
| PostgreSQL | 14+ (produksi memakai **Neon**, cloud Postgres) | Database |
| `pg` (node-postgres) | 8.x | Driver koneksi Node.js → PostgreSQL |
| Nodemailer | 10.x | Kirim email via SMTP (Gmail) |
| Netlify Functions + `@netlify/blobs` | — | Scheduled function (expire pesanan) & penyimpanan file bukti bayar |
| Vitest | 3.x | Framework test |
| ESLint (`eslint-config-next`) | 9 | Linter |

### Arsitektur aplikasi secara sederhana

Project ini **full-stack Next.js**: tidak ada server backend terpisah.

```
Browser (pelanggan / admin)
        |
        | HTTP
        v
Next.js (dijalankan di Netlify)
  +-- Server Components  : halaman yang di-render di server, langsung query database
  +-- Server Actions     : fungsi "backend" (login, buat pesanan, ubah status, dll)
  +-- Route Handlers     : endpoint HTTP khusus (upload bukti bayar, lihat gambar bukti)
        |
        v
PostgreSQL (Neon)  <----  Netlify Scheduled Function (expire-orders, tiap 10 menit)
        ^
        |
Netlify Blobs / filesystem lokal  (gambar bukti pembayaran)
        ^
        |
SMTP Gmail (Nodemailer)  (email notifikasi ke admin)
```

Cara membacanya:

1. **Frontend** = halaman-halaman di `app/` yang berisi HTML/UI (file `.tsx`). Sebagian dirender di server (Server Component), sebagian interaktif di browser (Client Component, ditandai `"use client"`).
2. **Backend** = Server Actions (file dengan `"use server"`) dan Route Handlers (file `route.ts`). Mereka dipanggil dari halaman dan yang menulis/membaca database.
3. **Database** = PostgreSQL. Semua koneksi lewat satu "Pool" bersama di `lib/db.ts`. Logika bisnis berat (buat pesanan, ubah status, kembalikan stok) sengaja ditaruh di **fungsi-fungsi database** (PL/pgSQL dalam `database/schema.sql`), bukan di JavaScript.

### Cara frontend, backend, dan database saling terhubung

- Halaman (misal `app/builder/page.tsx`) memanggil fungsi query (`lib/queries.ts`) **langsung di server** saat render — tidak ada REST API di antaranya.
- Form pelanggan (misal checkout) memanggil **Server Action** (misal `createOrderAction` di `app/actions.ts`) lewat React. Server Action menjalankan query ke PostgreSQL, biasanya memanggil fungsi database seperti `create_order(...)`.
- Upload gambar bukti bayar tidak pakai Server Action, melainkan `fetch()` POST ke Route Handler `app/pesanan/[code]/bukti/route.ts`, karena butuh menangani file multipart.
- Verifikasi/login admin dipisah dari login pelanggan: cookie berbeda (`admin_session` vs `sc_session`), tabel berbeda (`admins` vs `customers`).

---

## 2. Struktur Folder

```
studio-craft/
├── app/                    # Seluruh halaman + backend (Next.js App Router)
│   ├── admin/              # Panel admin (dashboard, pesanan, stok, katalog, pelanggan, dll)
│   ├── akun/               # Halaman "Pesanan Saya" pelanggan yang login
│   ├── builder/            # Halaman rangkai produk (visual builder + checkout)
│   ├── daftar/             # Halaman registrasi pelanggan
│   ├── lupa-password/      # Form pengajuan reset password (dicatat, diproses admin)
│   ├── masuk/              # Halaman login pelanggan
│   ├── pesanan/            # Cek pesanan + detail pesanan + upload bukti bayar
│   └── reset-password/     # Halaman pasang password baru (dari link token)
├── database/               # Skema, migrasi, dan data awal (seed) PostgreSQL
│   └── migrations/         # 6 file migrasi SQL (dijalankan manual, berurutan)
├── docs/                   # Dokumentasi (file ini)
├── lib/                    # Kode bersama: database, auth, email, util, + unit test
├── netlify/
│   └── functions/          # Scheduled function Netlify (expire pesanan otomatis)
├── public/                 # File statis yang disajikan langsung (sisa template Next.js)
├── scripts/                # Skrip CLI untuk kelola akun admin (Node.js)
├── storage/
│   └── payment-proofs/     # Bukti bayar yang diupload, saat jalan di luar Netlify (lokal/dev)
├── tests/                  # Test integrasi (mock database) untuk Netlify function & alur order
└── (file-file konfigurasi di root — lihat tabel di bagian 3)
```

### Penjelasan folder penting

| Folder | Fungsi |
|---|---|
| `app/` | Jantung aplikasi. Di Next.js App Router, struktur folder = struktur URL. Contoh: `app/masuk/page.tsx` jadi halaman `/masuk`; `app/pesanan/[code]/page.tsx` jadi `/pesanan/SC-7K3Q9X` (kode dinamis). File `actions.ts` / `auth-actions.ts` di sini adalah backend (Server Actions), bukan halaman. |
| `app/admin/` | Area khusus admin, login terpisah. Punya `lib.ts` sendiri untuk session admin, rate-limit login, dan verifikasi pembayaran. Setiap subfolder = satu halaman dashboard. |
| `database/` | Semua definisi database. **Bukan otomatis dijalankan** — file SQL ini dieksekusi manual dengan `psql`. `schema.sql` berisi tabel + fungsi bisnis; `migrations/` berisi perubahan bertahap yang aman untuk database yang sudah jalan. |
| `lib/` | Modul bersama yang diimpor oleh `app/` dan `netlify/`: koneksi database, hash password, session, email, penyimpanan file, format Rupiah/tanggal, dll. File `*.test.ts` di sini adalah unit test-nya. |
| `netlify/functions/` | Kode yang dijalankan Netlify secara terjadwal (scheduled function), terpisah dari aplikasi Next.js tapi tetap memakai `lib/db.ts`. |
| `public/` | File statis. Isinya 5 SVG bawaan template Next.js (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) — **tidak ada satu pun yang direferensikan oleh kode aplikasi**. Kemungkinan besar bisa dihapus; ditandai juga di bagian 3. |
| `scripts/` | Alat bantu command-line (bukan bagian dari website): membuat akun admin pertama, mengganti password admin. Dijalankan dengan `node --env-file=.env.local scripts/...`. |
| `storage/payment-proofs/` | Lokasi fisik gambar bukti pembayaran **hanya saat aplikasi jalan di luar Netlify** (development lokal). Di Netlify, penyimpanannya pindah ke Netlify Blobs (lihat `lib/proof-storage.ts`). Folder ini di-gitignore (isinya data pelanggan). |
| `tests/` | Test dengan Vitest yang mem-*mock* Pool database — tidak pernah menyentuh database sungguhan. |
| `.next/`, `node_modules/`, `.git/` | Folder hasil generate & dependency — **diabaikan** dari dokumentasi ini sesuai aturan. |

---

## 3. Fungsi Setiap File

### 3.1 File di root

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `package.json` | package.json | Daftar dependency dan perintah npm: `dev` (jalankan dev server), `build`, `start`, `lint` (ESLint), `test` (Vitest). | npm, Netlify (saat build & deploy) | Menentukan versi Next.js, React, pg, Nodemailer, Vitest yang dipakai seluruh project |
| `package-lock.json` | package-lock.json | Mengunci versi persis tiap dependency agar instalasi konsisten. | npm | Pasangan otomatis dari `package.json` |
| `next.config.ts` | next.config.ts | Konfigurasi Next.js: mengaktifkan `cacheComponents`, `partialPrefetching`, dan mendaftarkan plugin Tailwind 4 ke Turbopack untuk file CSS. | `next dev` / `next build` | Terhubung ke dependency `@tailwindcss/turbopack` dan styling di `app/globals.css` |
| `tsconfig.json` | tsconfig.json | Konfigurasi TypeScript: mode `strict`, alias `@/*` = root project (maksud `import { pool } from "@/lib/db"`), `noEmit` (Next.js yang mengompilasi). | TypeScript compiler, editor, Vitest | Alias `@/` dipakai hampir semua file di `app/`, `lib/`, `netlify/` |
| `eslint.config.mjs` | eslint.config.mjs | Konfigurasi ESLint: memakai aturan `eslint-config-next` (core-web-vitals + TypeScript) dan mengabaikan folder hasil build. | `npm run lint` | Berdasarkan rules dari `eslint-config-next` |
| `vitest.config.ts` | vitest.config.ts | Konfigurasi Vitest: environment `node`, setup file, dan alias `@/` yang sama dengan tsconfig. | `npm run test` | Menjalankan semua file `*.test.ts` dan `tests/*.test.mts` |
| `vitest.setup.ts` | vitest.setup.ts | Memuat `.env.local` ke `process.env` sebelum test jalan (Vitest tidak memuat env otomatis), supaya test yang butuh `DATABASE_URL` bisa jalan. | Vitest (via `vitest.config.ts`) | Membaca `.env.local`; berjalan sebelum `lib/customer-auth-reset.test.ts` (test yang menyentuh DB) |
| `.gitignore` | .gitignore | Daftar file/folder yang tidak masuk git: `node_modules`, `.next`, `.env*`, `/storage/`, `*.tsbuildinfo`, dll. | git | Melindungi rahasia (env) dan data upload (storage) dari repository |
| `.editorconfig` | .editorconfig | **[batasan]** Berisi aturan indentasi/format untuk editor, tetapi isinya adalah aturan bahasa **C++** (`cpp_indent_*`, `cpp_space_*`) — tidak relevan untuk project TypeScript ini. Kemungkinan besar sisa template/aturan editor lain dan tidak berpengaruh pada kode aplikasi. | Editor (VS Code dkk.) | Tidak terhubung ke file aplikasi mana pun |
| `next-env.d.ts` | next-env.d.ts | File deklarasi tipe yang **dibuat otomatis oleh Next.js** (`/// <reference types="next" />`). Jangan diedit. | TypeScript compiler | Di-generate oleh Next.js; masuk daftar ignore git |
| `tsconfig.tsbuildinfo` | tsconfig.tsbuildinfo | Cache build TypeScript (hasil `incremental: true` di tsconfig). Boleh dihapus kapan saja, akan dibuat ulang. | TypeScript compiler | Di-generate; masuk daftar ignore git |
| `README.md` | README.md | Penjelasan singkat project (pre-order produk handmade), cara menjalankan dev server, dan tech stack. | Pembaca manusia | Ringkasan; detail teknis ada di dokumen ini |
| `AGENTS.md` | AGENTS.md | Instruksi untuk agent AI (seperti saya) yang mengerjakan repo: mengingatkan bahwa versi Next.js ini punya breaking changes dan harus baca dokumen di `node_modules/next/dist/docs/`. Ditulis ulang otomatis oleh `next dev`. | Agent AI / developer | Tidak diimpor oleh kode aplikasi |
| `.env.local` | .env.local | File environment variables lokal (rahasia, di-gitignore). Isinya dibahas di bagian 6 — **nilainya tidak ditampilkan di dokumen ini**. | Next.js runtime, Vitest (via `vitest.setup.ts`), skrip Node (`--env-file`) | Sumber nilai `DATABASE_URL`, `ADMIN_SECRET`, `APP_URL`, `SMTP_*`, `ADMIN_NOTIFY_EMAIL` |

### 3.2 Folder `app/` (level atas)

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `app/layout.tsx` | layout.tsx | Layout root seluruh website: memuat font Google "Tinos", metadata (judul "Studio Craft"), dan `globals.css`. | Next.js (dipakai semua halaman) | Membungkus semua `page.tsx`; memuat `app/globals.css` |
| `app/page.tsx` | page.tsx | Halaman beranda `/`: judul, tombol "Mulai Merangkai" (ke `/builder`), dan tautan Masuk/Daftar/Pesanan. | Pengunjung | Menautkan ke halaman `/builder`, `/masuk`, `/daftar`, `/akun`, `/pesanan` |
| `app/globals.css` | globals.css | CSS global: import Tailwind 4, definisi variabel warna tema (background, foreground, muted) dan font default. | Semua halaman (via layout) | Variabel `--font-tinos` diset oleh `app/layout.tsx`; class `bg-foreground`, `text-muted`, dll. dipakai di seluruh halaman |
| `app/favicon.ico` | favicon.ico | Ikon tab browser. | Browser | — |
| `app/actions.ts` | actions.ts | **Server Action `createOrderAction`** — backend pembuatan pesanan: validasi input (UUID, nomor WA, metode bayar), cek batch open, cek login, lalu panggil fungsi database `create_order(...)` dan mengaitkan pesanan ke akun customer. | `app/builder/CheckoutPanel.tsx` | Memakai `lib/db.ts`, `lib/queries.ts` (getOpenBatch), `lib/customer-auth.ts` (getCustomer); memanggil fungsi DB `create_order` |
| `app/auth-actions.ts` | auth-actions.ts | **Server Actions autentikasi pelanggan**: `registerAction` (daftar), `loginAction` (masuk + redirect aman), `logoutAction`, `requestPasswordResetAction` (catat permintaan reset), `resetPasswordAction` (pasang password baru dari token). | Halaman `daftar`, `masuk`, `lupa-password`, `reset-password`, dan form logout di `akun` | Memakai `lib/customer-auth.ts` (hash/verify password, session, token reset), `lib/safe-redirect.ts`, `lib/db.ts` |
| `app/builder/page.tsx` | page.tsx (builder) | Halaman `/builder`: mengambil data katalog (`getBuilderData`) dan status login, lalu menyerahkan ke komponen `Builder`. | Pengunjung / pelanggan | Memanggil `lib/queries.ts` & `lib/customer-auth.ts`; me-render `Builder.tsx` |
| `app/builder/Builder.tsx` | Builder.tsx | Komponen interaktif rangkai manik (Client Component): preview SVG gelang/oval, validasi kapasitas & stok secara lokal, tombol undo/reset, fitur "Rangkai Nama Otomatis" (mengubah teks jadi manik huruf), katalog manik dengan filter kategori dan sisa stok. | Halaman builder | Menerima data dari `lib/queries.ts` (tipe dari `lib/types.ts`); memuat draft via `lib/builder-draft.ts`; me-render `CheckoutPanel.tsx` |
| `app/builder/CheckoutPanel.tsx` | CheckoutPanel.tsx | Panel checkout (Client Component): form nama/WhatsApp/catatan, pilihan QRIS atau tunai, tombol "Buat Pesanan" yang memanggil `createOrderAction`; jika belum login, muncul peringatan + opsi simpan draft ke localStorage lalu ke halaman login. | `Builder.tsx` | Memanggil `app/actions.ts`; menyimpan draft via `lib/builder-draft.ts`; format harga dari `lib/format.ts` |
| `app/daftar/page.tsx` | page.tsx | Halaman registrasi (Client Component): form nama, email, WhatsApp opsional, password; memanggil `registerAction` lewat `useActionState`. | Calon pelanggan | Memanggil `app/auth-actions.ts` |
| `app/masuk/page.tsx` | page.tsx | Halaman login (Client Component): form email+password, mendukung parameter `?from=` (redirect setelah login, divalidasi) dan `?reset=1` (pesan sukses ganti password). | Pelanggan | Memanggil `loginAction` di `app/auth-actions.ts` |
| `app/lupa-password/page.tsx` | page.tsx | Halaman pengajuan reset password: form email → `requestPasswordResetAction` (hanya MENCATAT permintaan; link dibuat admin). Setelah kirim tampil pesan generik + tautan WhatsApp admin. | Pelanggan lupa password | Memanggil `app/auth-actions.ts`; data permintaan tersimpan di tabel `password_reset_requests` dan tampil di `app/admin/page.tsx` |
| `app/reset-password/page.tsx` | page.tsx | Halaman pasang password baru `/reset-password?token=...`: membungkus form client. | Pemilik link reset dari admin | Me-render `reset-password/Form.tsx` |
| `app/reset-password/Form.tsx` | Form.tsx | Form password baru (Client Component): validasi panjang & konfirmasi, memanggil `resetPasswordAction` dengan token dari URL. | Halaman reset-password | Memanggil `app/auth-actions.ts` → `lib/customer-auth.ts` (consumePasswordResetToken) |
| `app/akun/page.tsx` | page.tsx | Halaman `/akun` "Pesanan Saya": wajib login (redirect ke `/masuk` jika tidak), menampilkan daftar semua pesanan milik akun + tombol logout. | Pelanggan yang login | Memakai `lib/customer-auth.ts`, `lib/queries.ts` (getOrdersForCustomer), `lib/status.ts`, `lib/format.ts`, dan `logoutAction` |
| `app/pesanan/page.tsx` | page.tsx | Halaman "Cek Pesanan" `/pesanan`: form input kode pesanan (mis. SC-7K3Q9X) lalu pindah ke `/pesanan/<kode>`. Tanpa login — cocok untuk pesanan tanpa akun. | Siapa pun | Menautkan ke `app/pesanan/[code]/page.tsx` |
| `app/pesanan/[code]/page.tsx` | page.tsx | Halaman detail pesanan `/pesanan/[code]`: menampilkan status, rincian rangkaian manik, total, batas waktu; jika QRIS + menunggu bayar, menampilkan gambar QRIS (dari `payment_settings`) dan form upload bukti; jika tunai, instruksi bayar ke penjual. Kode divalidasi pola `SC-XXXXXX`. | Siapa pun dengan kode pesanan | Memakai `lib/queries.ts` (getOrderByCode, getPaymentSettings), `lib/format.ts`, `lib/status.ts`, me-render `ProofForm.tsx` |
| `app/pesanan/[code]/ProofForm.tsx` | ProofForm.tsx | Form upload bukti bayar (Client Component): kirim file ke `/pesanan/<kode>/bukti` via `fetch` POST, tampilkan pesan sukses/gagal. | Halaman detail pesanan (mode QRIS) | Memanggil Route Handler `app/pesanan/[code]/bukti/route.ts` |
| `app/pesanan/[code]/bukti/route.ts` | route.ts | **Route Handler POST** upload bukti bayar: validasi file (maks 3 MB, JPG/PNG/WEBP, cek *magic bytes* agar bukan file palsu), kunci baris pesanan (`FOR UPDATE`), cek status & batas waktu, cek kepemilikan (pesanan milik akun hanya boleh diupload pemiliknya), simpan file lewat `saveProof`, tandai `payments.proof_url`, ubah status pesanan ke `awaiting_verification`. | `ProofForm.tsx` | Memakai `lib/db.ts`, `lib/proof-storage.ts`, `lib/customer-auth.ts` |
| `app/admin/layout.tsx` | layout.tsx | Layout area admin: hanya membungkus children (tanpa UI bersama). Mengekspor konstanta `instant = false` — **[batasan]** tidak ada kode lain di project ini yang mengimpornya, fungsinya tidak bisa dipastikan dari source yang ada. | Next.js untuk semua halaman `/admin/*` | Tidak memeriksa login (pemeriksaan dilakukan per halaman via `requireAdmin`) |
| `app/admin/lib.ts` | lib.ts | **Pusat keamanan admin**: session cookie `admin_session` ditandatangani HMAC-SHA256 dengan `ADMIN_SECRET` (berlaku 12 jam), `verifyPassword`/`hashPassword` (scrypt, format sama dengan skrip CLI), hash dummy agar waktu respons login seragam (anti user-enumeration), rate-limit login (maks 5 gagal / 15 menit, tersimpan di tabel `admin_login_throttle`), `getAdmin`/`requireAdmin` (proteksi halaman), dan `setVerification` (setujui/tolak bukti bayar → panggil fungsi DB `change_order_status`). | Semua halaman & action admin | Memakai `lib/db.ts`; tabel `admins` + `admin_login_throttle`; dipakai `admin/page.tsx`, `login`, `pesanan`, `password`, `pelanggan`, `stok`, `katalog`, `order-actions.ts` |
| `app/admin/page.tsx` | page.tsx | **Dashboard admin `/admin`**: ringkasan jumlah pesanan per status, daftar permintaan reset password (tombol "Buat Link Reset" → `createPasswordResetToken`, tandai diproses), daftar pesanan COD belum dibayar, riwayat 20 pembayaran terverifikasi, dan antrean bukti QRIS menunggu verifikasi. | Admin (wajib login) | Memakai `admin/lib.ts`, `lib/customer-auth.ts`, query langsung ke tabel `orders`, `payments`, `password_reset_requests` |
| `app/admin/login/page.tsx` | page.tsx | Halaman login admin: form email+password, verifikasi scrypt (selalu dijalankan walaupun email tidak ada, pakai hash dummy), rate-limit, lalu buat session. | Admin | Memakai `admin/lib.ts`; tabel `admins` |
| `app/admin/order-actions.ts` | order-actions.ts | Server Actions admin untuk pesanan: `confirmCashPayment` (konfirmasi uang tunai COD diterima → payments verified + paid_at terisi, satu query transaksional) dan `changeOrderStatus` (ubah status: mulai produksi, siap diambil, selesai, batal) — keduanya memanggil/melewati fungsi DB `change_order_status`. | `app/admin/pesanan/[code]/page.tsx` | Memakai `admin/lib.ts` (requireAdmin, pool) |
| `app/admin/pesanan/page.tsx` | page.tsx | Halaman daftar semua pesanan dengan filter status (tab: Menunggu Pembayaran, Terkonfirmasi, dst), maks 200 pesanan terbaru. | Admin | Memakai `admin/lib.ts`, `lib/status.ts`, `lib/format.ts` |
| `app/admin/pesanan/[code]/page.tsx` | page.tsx | Halaman detail pesanan versi admin: data pemesan, rangkaian manik + rekap "yang perlu disiapkan", gambar bukti bayar (via route `/admin/bukti/[code]`), tombol Setujui/Tolak bukti QRIS, konfirmasi COD, alur status (produksi → siap → selesai), form pembatalan dengan alasan, dan riwayat perubahan status. | Admin | Memakai `admin/lib.ts` (setVerification), `admin/order-actions.ts`, query ke `orders`, `order_items`, `order_status_logs`, `payments` |
| `app/admin/bukti/[code]/route.ts` | route.ts | **Route Handler GET** untuk menampilkan gambar bukti pembayaran: hanya admin yang login, ambil `proof_url` terbaru dari `payments`, baca file via `readProof`, kirim dengan header `Cache-Control: private, no-store`. | Tag `<img>` di detail pesanan admin | Memakai `admin/lib.ts` (getAdmin), `lib/proof-storage.ts` |
| `app/admin/pelanggan/page.tsx` | page.tsx | Halaman kelola pelanggan: daftar semua akun customer + penanda "reset menunggu dipakai", dan form "Buat Tautan Reset Password" → membuat token (berlaku 30 menit, sekali pakai) dan menampilkan link lengkap (`APP_URL` + `/reset-password?token=...`) yang disalin admin dan dikirim manual ke email pelanggan. | Admin | Memakai `admin/lib.ts`, `lib/customer-auth.ts` (createPasswordResetToken), `lib/app-url.ts` |
| `app/admin/pelanggan/CopyLinkButton.tsx` | CopyLinkButton.tsx | Tombol "Salin Link" (Client Component): menyalin link reset ke clipboard browser. Link tidak dikirim ke mana pun dari sini. | `admin/pelanggan/page.tsx` | — |
| `app/admin/password/page.tsx` | page.tsx | Halaman ganti password admin: verifikasi password lama, validasi password baru (8–100 karakter, konfirmasi cocok), simpan hash scrypt baru. | Admin | Memakai `admin/lib.ts` (verify/hash), tabel `admins` |
| `app/admin/stok/page.tsx` | page.tsx | Halaman manajemen stok manik: tabel semua manik (nama, kategori, stok dengan pewarnaan habis/sedikit/tersedia), tiga bentuk input: tambah (+), kurangi (−), dan set langsung. | Admin | Memanggil `admin/stok/stock-action.ts`; data dari tabel `beads` + `bead_categories` |
| `app/admin/stok/stock-action.ts` | stock-action.ts | Server Action `updateBeadStock`: mode add/subtract/set dengan validasi; subtract menolak jika stok tidak cukup; setelah berhasil memanggil `revalidatePath` agar halaman stok dan builder menyegarkan data. | `admin/stok/page.tsx` | Memakai `admin/lib.ts`; tabel `beads` |
| `app/admin/katalog/page.tsx` | page.tsx | Halaman manajemen katalog manik: form tambah manik baru (nama, kategori, karakter/huruf, warna hex, harga, lebar mm — stok awal 0) dan daftar manik dengan form edit per baris + tombol aktif/nonaktifkan. | Admin | Memanggil `admin/katalog/action.ts`; data dari tabel `beads` + `bead_categories` |
| `app/admin/katalog/action.ts` | action.ts | Server Actions katalog: `createBead` (insert manik baru), `updateBead` (update), `toggleBeadStatus` (aktif/nonaktif), semuanya dengan validasi ketat (UUID, hex warna, harga, lebar) dan `revalidatePath`. | `admin/katalog/page.tsx` | Memakai `admin/lib.ts`; tabel `beads` |

### 3.3 Folder `lib/`

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `lib/db.ts` | db.ts | Satu **Pool PostgreSQL bersama** untuk seluruh aplikasi (customer + admin + Netlify function). Pool di-cache di `globalThis` agar tidak dibuat berulang saat hot-reload dev / invokasi serverless hangat. | Semua file yang query database | Sumber `DATABASE_URL`; diimpor oleh `lib/queries.ts`, `lib/customer-auth.ts`, `app/actions.ts`, `app/auth-actions.ts`, `app/admin/lib.ts`, route handlers, `netlify/functions/expire-orders.mts` |
| `lib/queries.ts` | queries.ts | Fungsi baca data (hanya SELECT): `getOpenBatch` (batch pre-order berstatus open, tanpa cek jendela waktu — "Always Open Preorder"), `getBuilderData` (produk+ukuran+kategori+manik+batch untuk builder), `getOrderByCode` (detail pesanan + item + status penolakan), `getOrdersForCustomer`, `getPaymentSettings` (nama merchant, gambar QRIS, instruksi). | Halaman builder, detail pesanan, akun; `app/actions.ts` | Memakai `lib/db.ts`; tipe dari `lib/types.ts` |
| `lib/types.ts` | types.ts | Definisi tipe TypeScript bersama: `ProductType`, `SizeOption`, `Bead`, `Batch`, `BuilderData`, `OrderDetail`, `OrderSummary`, `PaymentSettings`, `FormState`. | `lib/queries.ts`, `Builder.tsx`, form-form auth | Kontrak data antara query database dan komponen UI |
| `lib/customer-auth.ts` | customer-auth.ts | **Autentikasi pelanggan**: hash/verify password (scrypt), session login (token acak 32 byte, disimpan sebagai SHA-256 hash di tabel `customer_sessions`, cookie `sc_session` httpOnly 30 hari), `getCustomer` (identitas dari cookie), dan seluruh mekanisme **reset password**: `createPasswordResetToken` (token sekali pakai, 30 menit, maks 3/jam; token lama dinonaktifkan; hanya hash token tersimpan), `consumePasswordResetToken` (pakai token dalam transaksi + `FOR UPDATE`), `invalidateCustomerSessions`, `recordPasswordResetRequest` (catat pengajuan + rate limit 3/jam + trigger email notifikasi admin dengan batas tunggu 5 detik). | `app/auth-actions.ts`, `app/actions.ts`, `app/akun/page.tsx`, route bukti, `admin/page.tsx`, `admin/pelanggan/page.tsx` | Memakai `lib/db.ts`, `lib/email.ts`; tabel `customers`, `customer_sessions`, `customer_password_resets`, `password_reset_requests` |
| `lib/email.ts` | email.ts | **Modul email SMTP (Nodemailer)**: `readSmtpConfig` (validasi `SMTP_*` + `ADMIN_NOTIFY_EMAIL`; env tidak pernah dicetak), `getTransporter` (transporter di-cache; timeout ketat 8 detik; port 465 = TLS langsung), `buildResetRequestEmail` (isi notifikasi permintaan reset — sengaja TIDAK memuat token/password/link), `sendAdminPasswordResetNotification` (kirim hanya ke `ADMIN_NOTIFY_EMAIL`; **tidak pernah melempar exception** — kegagalan email tidak menggagalkan pencatatan permintaan; dinonaktifkan saat test). | `lib/customer-auth.ts` | Tabel tidak tersentuh; database tetap sumber kebenaran |
| `lib/proof-storage.ts` | proof-storage.ts | Penyimpanan file bukti pembayaran dengan **dua mode**: di Netlify (dideteksi dari env `NETLIFY`/`NETLIFY_BLOBS_CONTEXT`) memakai **Netlify Blobs** store privat `payment-proofs`; di luar Netlify (dev lokal) memakai filesystem `storage/payment-proofs/`. Fungsi: `saveProof`, `readProof`. | Route `pesanan/[code]/bukti` (tulis), route `admin/bukti/[code]` (baca) | Prefix `payment-proofs/` disimpan di kolom `payments.proof_url` |
| `lib/app-url.ts` | app-url.ts | Menentukan **alamat dasar aplikasi** untuk link absolut (link reset password): membaca env `APP_URL`, bukan Host header. Development boleh fallback `http://localhost:3000`; production wajib `APP_URL` valid https dan tidak boleh menunjuk localhost. | `admin/pelanggan/page.tsx` | Dipasangkan dengan `createPasswordResetToken` |
| `lib/builder-draft.ts` | builder-draft.ts | Simpan/muat **draft rangkaian** di `localStorage` browser (kunci `builder_draft`): productId, sizeId, beadIds. Draft bertahan walaupun tab ditutup; dibersihkan setelah dimuat; data divalidasi (maks 100 manik). | `Builder.tsx`, `CheckoutPanel.tsx` | Klien murni — tidak menyentuh server |
| `lib/format.ts` | format.ts | Util format: `rupiah` (format Rupiah), `formatDateTime` & `formatDate` (tanggal Indonesia, zona `Asia/Jakarta`). | Halaman akun, detail pesanan (customer & admin) | — |
| `lib/safe-redirect.ts` | safe-redirect.ts | Validasi path redirect setelah login: hanya boleh ke path internal yang diizinkan (`/`, `/akun`, `/builder`, `/pesanan`, dan turunannya); menolak URL eksternal, `//host`, backslash — mencegah *open redirect*. | `app/auth-actions.ts` (loginAction) | — |
| `lib/status.ts` | status.ts | Terjemahan kode status pesanan ke label Indonesia (pending_payment → "Menunggu Pembayaran", dst). Khusus: pesanan `cancelled` yang bukti bayarnya ditolak tampil sebagai "Ditolak". | Halaman akun, detail pesanan, daftar & detail pesanan admin | Nilai cocok dengan CHECK constraint kolom `orders.status` di `database/schema.sql` |
| `lib/app-url.test.ts` | app-url.test.ts | Unit test `resolveAppBaseUrl` (fallback dev, wajib https di production, tolak localhost di production, normalisasi trailing slash). | `npm run test` (Vitest) | Menguji `lib/app-url.ts` |
| `lib/builder-draft.test.ts` | builder-draft.test.ts | Unit test save/load draft dengan stub `localStorage`. | Vitest | Menguji `lib/builder-draft.ts` |
| `lib/customer-auth.test.ts` | customer-auth.test.ts | Unit test hash & verify password pelanggan (tanpa database). | Vitest | Menguji bagian scrypt `lib/customer-auth.ts` |
| `lib/customer-auth-reset.test.ts` | customer-auth-reset.test.ts | Test alur reset password. **[catatan]** File ini mengimpor `lib/db` langsung (tidak di-mock), sehingga menjalankannya memerlukan `DATABASE_URL` yang valid — dimuat oleh `vitest.setup.ts` dari `.env.local`. | Vitest | Menguji `lib/customer-auth.ts` terhadap database sungguhan |
| `lib/email.test.ts` | email.test.ts | Unit test fungsi murni email: `buildResetRequestEmail` (pastikan tanpa token/link) dan `readSmtpConfig` (config lengkap/kurang/port salah). Tidak pernah kirim SMTP sungguhan. | Vitest | Menguji `lib/email.ts` |
| `lib/safe-redirect.test.ts` | safe-redirect.test.ts | Unit test daftar path yang boleh/ditolak untuk redirect. | Vitest | Menguji `lib/safe-redirect.ts` |

### 3.4 Folder `database/`

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `database/schema.sql` | schema.sql | **Definisi lengkap database** (PostgreSQL 14+): tabel `admins`, `customers`, `customer_sessions`, `product_types`, `size_options`, `bead_categories`, `beads`, `preorder_batches`, `payment_settings`, `orders`, `custom_uploads`, `order_items`, `payments`, `stock_movements`, `order_status_logs`, view `v_batch_bead_requirements`, serta **fungsi bisnis PL/pgSQL**: `generate_order_code` (kode SC-XXXXXX tanpa karakter membingungkan), `adjust_stock`, `create_order` (validasi + kunci stok + hitung harga + buat pesanan + item + cadangkan stok + catat payment & log, semua dalam SATU transaksi), `release_order_stock`, `change_order_status` (menerapkan aturan transisi status + efek samping stok/pembayaran/log), `expire_unpaid_orders` (tandai kedaluwarsa, stok kembali). | Dijalankan manual via `psql`; kode aplikasi memanggil fungsi-fungsi di dalamnya | Dipanggil dari `app/actions.ts` (`create_order`), `admin/lib.ts` & `admin/order-actions.ts` (`change_order_status`), `netlify/functions/expire-orders.mts` (`expire_unpaid_orders`) |
| `database/migrations/001_admin_login_throttle.sql` | 001 | Tambah tabel `admin_login_throttle` (hitungan gagal login per email) agar rate-limit login admin tetap bekerja di serverless. Tanpa tabel ini rate-limit dilewati (login tetap jalan). | Dijalankan manual | Dipakai `app/admin/lib.ts` |
| `database/migrations/002_record_customer_auth.sql` | 002 | Menyamakan database lama dengan fitur auth pelanggan: tabel `customers` & `customer_sessions`, kolom `orders.customer_id`, kolom `payment_settings.cash_expiry_hours`, dan `change_order_status` versi 4 parameter. Semua idempoten (aman dijalankan ulang). | Dijalankan manual | Mendukung `lib/customer-auth.ts` |
| `database/migrations/003_order_expiry_7_days.sql` | 003 | Mengubah aturan batas waktu bayar menjadi **7 hari sejak pesanan dibuat** (sebelumnya: QRIS = `qris_expiry_hours`, tunai = sampai batch tutup); `expire_unpaid_orders` versi baru dengan guard `paid_at IS NULL`; menghitung ulang `expires_at` pesanan pending lama. | Dijalankan manual | Mengganti `create_order` & `expire_unpaid_orders` |
| `database/migrations/004_customer_password_reset.sql` | 004 | Tambah tabel `customer_password_resets` (token reset sekali pakai: hash, customer, kedaluwarsa, used_at). | Dijalankan manual | Dipakai `lib/customer-auth.ts` |
| `database/migrations/005_password_reset_requests.sql` | 005 | Tambah tabel `password_reset_requests` (pengajuan reset dari halaman publik: email, waktu, processed_at). Tidak menyimpan token. | Dijalankan manual | Dipakai `lib/customer-auth.ts` & `admin/page.tsx` |
| `database/migrations/006_always_open_preorder.sql` | 006 | Mengubah `create_order`: batch cukup berstatus `open` (tanpa cek tanggal `open_at`/`close_at`) — kebijakan "Always Open Preorder". | Dijalankan manual | Mengganti `create_order` versi 003 |
| `database/seed.sql` | seed.sql | Data contoh untuk database lokal: 3 jenis produk, 10 ukuran, 3 kategori, 26 manik huruf + 6 manik warna, pengaturan toko, 1 batch contoh berstatus `open`. Semua nilai ditegaskan sebagai **DUMMY**. Termasuk komentar cara mencoba `create_order` manual. | Dijalankan manual setelah schema.sql | Mengisi tabel yang dibaca `getBuilderData` |
| `database/seed.production.sql` | seed.production.sql | Versi seed untuk database production Neon (`neondb`) dengan pengaman: menolak jalan kalau database salah atau sudah ada data katalog; batch demo berstatus `draft` (belum bisa dipakai customer). | Dijalankan manual (sekali, saat setup production) | Sama isinya dengan seed.sql + guard |
| `database/seed.production.checklist.md` | seed.production.checklist.md | Daftar periksa go-live: semua nilai demo (harga, stok, lebar mm, kapasitas) yang wajib diganti sebelum batch diaktifkan, plus langkah sebelum go-live (isi QRIS, buat batch asli, buat admin pertama). | Pembaca manusia / operator | Merujuk isi `seed.production.sql` |

### 3.5 Folder `netlify/`

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `netlify/functions/expire-orders.mts` | expire-orders.mts | **Netlify Scheduled Function**: tiap 10 menit (`*/10 * * * *`) memanggil `SELECT expire_unpaid_orders()` — hanya pemanggil; logika expiry ada di database. Mengembalikan JSON `{ expired: <jumlah> }`. Error dibiarkan menyebar agar terlihat di log Netlify. | Scheduler Netlify (hanya pada deployment published) | Memakai `lib/db.ts`; fungsi DB dari `database/schema.sql` + migration 003; dites oleh `tests/expire-orders.test.mts` |

### 3.6 Folder `scripts/`

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `scripts/create-admin.mjs` | create-admin.mjs | Membuat akun admin pertama: `node --env-file=.env.local scripts/create-admin.mjs email "Nama"`. Password diminta tersembunyi (tidak lewat argumen CLI), di-hash scrypt format `scrypt$salt$hash`, lalu INSERT ke tabel `admins`. | Operator (CLI) | Format hash identik dengan `app/admin/lib.ts`; memakai `scripts/prompt-password.mjs` |
| `scripts/prompt-password.mjs` | prompt-password.mjs | Utilitas membaca password dari stdin tanpa menampilkan karakter (mendukung TTY dan piped input, tombol Backspace, Ctrl+C). | `create-admin.mjs`, `set-admin-password*.mjs` | — |
| `scripts/set-admin-password.mjs` | set-admin-password.mjs | Ganti password admin + mengaktifkan akun (`is_active=true`) dan opsional ganti nama. UPDATE langsung ke tabel `admins`. | Operator (CLI) | Memakai `prompt-password.mjs` |
| `scripts/set-admin-password-neutral.mjs` | set-admin-password-neutral.mjs | Varian yang lebih aman: HANYA mengubah `password_hash` (tidak menyentuh kolom lain), dalam transaksi eksplisit (ROLLBACK jika bukan tepat 1 baris), menampilkan host/port/nama database (bukan kredensial) sebelum mengetik password. | Operator (CLI) | Memakai `prompt-password.mjs` |

### 3.7 Folder `tests/`

| Path | Nama file | Fungsi utama | Dipakai oleh | Hubungan dengan file lain |
|---|---|---|---|---|
| `tests/expire-orders.test.mts` | expire-orders.test.mts | Test scheduled function: memastikan query `expire_unpaid_orders()` benar, respons JSON benar, error diteruskan, tidak ada koneksi DB saat modul diimpor, dan jadwal cron `*/10 * * * *`. Database di-mock sepenuhnya. | Vitest | Menguji `netlify/functions/expire-orders.mts` dengan mock `lib/db.ts` |
| `tests/get-open-batch.test.mts` | get-open-batch.test.mts | Test kebijakan "Always Open Preorder": SQL `getOpenBatch` tidak lagi memfilter jendela waktu, batch open tetap tersedia walau close_at lewat, dan guard `createOrderAction` (tolak saat tidak ada batch open, tolak saat belum login). Database dan `getCustomer` di-mock. | Vitest | Menguji `lib/queries.ts` + `app/actions.ts` dengan mock `lib/db.ts` |

### 3.8 Folder `public/`, `storage/`, `.vscode/`

| Path | Fungsi | Keterangan |
|---|---|---|
| `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` | File statis sisa template awal Next.js. **[batasan]** Tidak ada satu pun yang direferensikan di kode aplikasi (saya memeriksa seluruh `app/` dan `lib/`). Kemungkinan besar aman dihapus, tapi tidak diubah dalam dokumentasi ini. | Browser saja |
| `storage/payment-proofs/1c57b313-...-1796982301683.jpg` | Contoh bukti pembayaran yang pernah diupload saat development lokal (format nama: `<id-pesanan>-<timestamp>.jpg`, persis pola di `bukti/route.ts`). Folder ini di-gitignore karena berisi data nyata. | Ditulis `lib/proof-storage.ts` (mode lokal) |
| `.vscode/settings.json` | Pengaturan VS Code: hanya nama workspace untuk ekstensi Live Server. **[batasan]** Live Server sendiri tidak dipakai dalam workflow Next.js — kemungkinan sisa pengaturan lama. | Editor |

---

## 4. Alur Kerja Fitur

### 4.1 Registrasi dan login pelanggan

1. Pelanggan membuka `/daftar` (`app/daftar/page.tsx`), mengisi nama, email, WhatsApp (opsional), password (min. 8 karakter).
2. Submit → Server Action `registerAction` (`app/auth-actions.ts`):
   - Validasi input di server (bukan cuma di HTML).
   - Password di-hash **scrypt** (`lib/customer-auth.ts` → format `scrypt$salt$hash`).
   - INSERT ke tabel `customers` dengan `ON CONFLICT DO NOTHING` — kalau email sudah ada, tampil pesan "Email ini sudah terdaftar".
   - Sukses → `createSession`: token acak 32 byte, **hanya hash-nya** disimpan di tabel `customer_sessions` (berlaku 30 hari), token asli ditaruh di cookie `sc_session` (httpOnly, sameSite lax, secure di production). Redirect ke `/akun`.
3. Login di `/masuk` → `loginAction`: cari customer by email (lowercase), verify scrypt, buat session sama seperti di atas. Parameter `?from=` divalidasi oleh `lib/safe-redirect.ts` agar tidak bisa dipakai open-redirect.
4. Setiap request berikutnya, `getCustomer()` membaca cookie `sc_session`, meng-hash, dan mencocokkannya dengan tabel `customer_sessions` (cek kedaluwarsa).

### 4.2 Pembuatan pesanan

1. Pelanggan membuka `/builder`. Server (`builder/page.tsx`) mengambil seluruh data katalog dari database via `getBuilderData()` (produk, ukuran, kategori, manik, batch open) dan status login.
2. `Builder.tsx` merangkai di browser: klik manik → ditambahkan ke desain; validasi lokal menolak jika stok kurang atau kapasitas ukuran penuh (jumlah manik atau total lebar mm). Ada fitur "Rangkai Nama Otomatis": teks diubah menjadi manik huruf.
3. Tombol "Lanjut Pesan" → jika belum login, muncul peringatan; draft bisa disimpan ke localStorage (`lib/builder-draft.ts`) dan dipulihkan setelah login.
4. Panel checkout (`CheckoutPanel.tsx`): isi nama & kelas, WhatsApp, catatan, pilih bayar QRIS atau tunai → panggil Server Action `createOrderAction` (`app/actions.ts`).
5. `createOrderAction` validasi ulang semuanya di server, cek batch open dan login, lalu panggil **fungsi database `create_order(...)`** yang dalam satu transaksi:
   - memvalidasi batch/produk/ukuran,
   - mengunci baris manik dan cek stok,
   - menghitung ulang harga (base price + penyesuaian ukuran + total harga manik) — harga TIDAK dipercaya dari browser,
   - membuat pesanan + kode `SC-XXXXXX`,
   - mencatat tiap manik ke `order_items`,
   - mengurangi stok + mencatat `stock_movements`,
   - membuat catatan `payments` berstatus `pending` + log status awal.
6. `createOrderAction` mengaitkan pesanan ke akun (`orders.customer_id`), lalu redirect ke `/pesanan/<kode>`.

### 4.3 Pembayaran

**QRIS:**
1. Halaman `/pesanan/<kode>` (status `pending_payment`) menampilkan gambar QRIS dari tabel `payment_settings` + total + batas waktu bayar (7 hari sejak pesanan dibuat — hasil migration 003).
2. Pelanggan upload foto bukti (JPG/PNG/WEBP, maks 3 MB) lewat `ProofForm.tsx` → POST ke Route Handler `app/pesanan/[code]/bukti/route.ts`.
3. Handler memvalidasi isi file (magic bytes, bukan cuma tipe yang diklaim), mengunci baris pesanan, memastikan pesanan memang menunggu bukti QRIS dan belum lewat batas, memastikan pemilik pesanan (jika terikat akun), menyimpan file (Netlify Blobs di production / `storage/payment-proofs/` di lokal), mencatat `payments.proof_url`, dan mengubah status pesanan → `awaiting_verification`.

**Tunai (COD):**
1. Halaman pesanan menampilkan instruksi: tunjukkan kode pesanan dan bayar langsung ke penjual.
2. Pembayaran dicatat `pending` sampai admin mengonfirmasi (lihat 4.4). Pesanan COD tidak otomatis dianggap lunas saat status berubah jadi `confirmed` — `paid_at` hanya diisi lewat `confirmCashPayment` (atau otomatis untuk QRIS).

**Kedaluwarsa otomatis:**
- Scheduled function `expire-orders` jalan tiap 10 menit → memanggil `expire_unpaid_orders()`: pesanan yang masih `pending_payment`, belum dibayar, dan lewat `expires_at` diubah ke `expired` dan stoknya dikembalikan. Pesanan `awaiting_verification` tidak ikut kedaluwarsa.

### 4.4 Verifikasi pembayaran oleh admin

1. Admin login di `/admin/login` (verifikasi scrypt + rate-limit 5 gagal/15 menit + session HMAC 12 jam via `ADMIN_SECRET`).
2. Dashboard `/admin` menampilkan antrean "Menunggu verifikasi" (pesanan `awaiting_verification`).
3. Admin membuka detail pesanan `/admin/pesanan/<kode>` — gambar bukti dimuat lewat Route Handler `/admin/bukti/<kode>` (hanya admin, header no-store).
4. **Setujui** → `setVerification` (`admin/lib.ts`) memanggil `change_order_status(order, 'confirmed', admin)` → payments QRIS jadi `verified`, `paid_at` terisi, log tercatat.
5. **Tolak** (dengan alasan opsional) → `change_order_status(order, 'cancelled', admin, reason)` → stok dikembalikan, payments ditolak dengan alasan; pelanggan melihat status "Ditolak" beserta alasannya, dan bisa membuat pesanan baru.
6. Untuk COD: tombol "Konfirmasi pembayaran diterima" (`confirmCashPayment`) menandai payments `verified` + `paid_at` dalam satu query transaksional.

### 4.5 Pengelolaan pesanan (setelah bayar)

Alur status ditegakkan oleh fungsi database `change_order_status` (transisi tidak sah ditolak `INVALID_TRANSITION`):

```
pending_payment → awaiting_verification → confirmed → in_production → ready → completed
       \                    \                  \
        → expired            → cancelled        → cancelled (stok kembali; payments ditolak)
```

- Tombol di `/admin/pesanan/<kode>`: "Mulai produksi" (confirmed → in_production), "Tandai siap diambil" (→ ready), "Tandai selesai" (→ completed), "Batalkan pesanan" (dengan alasan).
- Semua perubahan tercatat di `order_status_logs` (siapa, kapan, dari status apa ke apa) dan ditampilkan sebagai riwayat di halaman detail.
- Daftar semua pesanan bisa difilter per status di `/admin/pesanan`.
- Stok manik dikelola di `/admin/stok` (tambah/kurang/set) dan katalog manik di `/admin/katalog` (tambah/edit/aktif-nonaktif).

### 4.6 Reset password

Desainnya **tanpa self-service penuh** — link reset hanya dibuat admin (keamanan lebih ketat, cocok untuk skala toko kecil):

1. Pelanggan yang lupa password membuka `/lupa-password`, mengisi email → `requestPasswordResetAction` → `recordPasswordResetRequest` (`lib/customer-auth.ts`): mencatat email + waktu ke tabel `password_reset_requests` (rate limit 3/jam/email), lalu mengirim **notifikasi email ke admin** (lihat 4.7). Respons ke pelanggan selalu generik agar keberadaan email tidak bisa ditebak.
2. Admin melihat permintaan di dashboard `/admin` atau membuat langsung dari `/admin/pelanggan` → tombol "Buat Tautan Reset" → `createPasswordResetToken`: token acak 32 byte, hanya hash-nya disimpan di `customer_password_resets`, berlaku **30 menit**, sekali pakai; token lama milik email yang sama dinonaktifkan.
3. Aplikasi menampilkan link lengkap `APP_URL + /reset-password?token=...` sekali; admin menyalinnya (`CopyLinkButton`) dan mengirim manual ke email pelanggan.
4. Pelanggan membuka link → `/reset-password` → `resetPasswordAction`: validasi password baru, `consumePasswordResetToken` (token dipakai sekali, dalam transaksi), **semua session lama dihapus** (`invalidateCustomerSessions`), password di-hash scrypt dan disimpan, redirect ke `/masuk?reset=1`.

### 4.7 Notifikasi email SMTP

- Satu-satunya email yang dikirim aplikasi ini: **notifikasi ke admin** saat ada pelanggan mengajukan reset password. Tidak ada email ke pelanggan.
- Pengirim: Nodemailer via SMTP (konfigurasi di env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), tujuan tunggal: `ADMIN_NOTIFY_EMAIL`. Koneksi/timeout 8 detik; port 465 pakai TLS langsung.
- Isi email (`buildResetRequestEmail`): email pelanggan pemohon + waktu + instruksi memproses lewat dashboard admin. **Sengaja tidak memuat token, password, atau link reset** — link hanya dibuat admin saat memproses.
- Keandalan: kegagalan SMTP **tidak pernah** menggagalkan pencatatan permintaan (database tetap sumber kebenaran; permintaan tetap muncul di dashboard admin). Ada batas tunggu 5 detik agar respons pelanggan tetap cepat. Saat test (`NODE_ENV=test`), pengiriman dinonaktifkan.

### 4.8 Proses deployment Netlify

1. **Aplikasi Next.js**: project dihubungkan ke Netlify; Netlify mendeteksi Next.js dan menjalankan `npm run build` (`next build`). Hasilnya disajikan sebagai fungsi serverless + CDN. Catatan: project ini **tidak memiliki `netlify.toml`** — konfigurasi (build command, plugin Next, environment variables) disetel lewat dashboard Netlify, bukan file di repo. **[batasan]** detail konfigurasi dashboard tidak dapat dibaca dari source code.
2. **Environment variables** diset di dashboard Netlify: `DATABASE_URL` (connection string **pooled** Neon, host `-pooler`), `ADMIN_SECRET`, `APP_URL` (domain production), `SMTP_*`, `ADMIN_NOTIFY_EMAIL`. `NETLIFY` / `NETLIFY_BLOBS_CONTEXT` diinjeksi otomatis oleh platform.
3. **Scheduled function** `netlify/functions/expire-orders.mts` ikut ter-deploy dan berjalan otomatis tiap 10 menit, tapi **hanya pada deployment "published"** (di Deploy Preview harus "Run now" manual).
4. **Bukti pembayaran** tersimpan di Netlify Blobs (store privat `payment-proofs`), diakses hanya lewat route aplikasi yang memeriksa login — tidak ada URL publik langsung.
5. **Database**: skema dibuat/diperbarui manual — `schema.sql` diikuti `migrations/001`–`006` berurutan via `psql` terhadap database Neon; data katalog diisi `seed.production.sql` (dengan guard database kosong), lalu nilai demo diganti sesuai `seed.production.checklist.md`, dan admin pertama dibuat dengan `scripts/create-admin.mjs`.

---

## 5. File Penting (wajib dipahami developer)

Diurutkan dari yang paling menentukan:

| # | File | Alasan wajib dipahami |
|---|---|---|
| 1 | `database/schema.sql` | Sumber kebenaran seluruh logika bisnis: transaksi pesanan, aturan stok, transisi status, kode pesanan. Memahami file ini = memahami 60% aplikasi. Mengubah alur order tanpa membaca sini hampir pasti merusak data. |
| 2 | `app/admin/lib.ts` | Seluruh keamanan area admin: format session cookie, HMAC + `ADMIN_SECRET`, rate-limit, proteksi `requireAdmin`, dan verifikasi pembayaran. Satu kesalahan di sini = lubang keamanan. |
| 3 | `lib/customer-auth.ts` | Seluruh keamanan pelanggan: hash password, session, dan mekanisme reset password (token, rate limit). Dipakai banyak file; perubahannya berdampak luas. |
| 4 | `app/actions.ts` + `app/auth-actions.ts` | Backend yang dipanggil frontend; tempat validasi input server-side. |
| 5 | `app/pesanan/[code]/bukti/route.ts` | Upload file + transaksi database + kontrol akses — pola paling kompleks di sisi request handling. |
| 6 | `lib/db.ts` | Satu Pool untuk semuanya; cara kerja koneksi serverless (pooled connection Neon) ada di komentarnya. |
| 7 | `lib/email.ts` | Aturan keamanan email (tanpa token, tanpa bocor kredensial, fail-safe) ditulis eksplisit di komentar — wajib dipertahankan saat mengubah. |
| 8 | `netlify/functions/expire-orders.mts` | Satu-satunya proses otomatis (expiry); memahaminya penting untuk memahami status `expired`. |
| 9 | `lib/proof-storage.ts` | Perbedaan penyimpanan lokal vs Netlify — sumber kebingungan klasik "kok file bukti tidak ketemu". |
| 10 | `database/migrations/003...` & `006...` | Mengubah aturan bawaan schema (expiry 7 hari, always-open preorder). Tanpa membaca ini, perilaku `create_order` tampak tidak konsisten dengan schema.sql. |
| 11 | `lib/app-url.ts` + `lib/safe-redirect.ts` | Keamanan link reset dan redirect — kecil tapi krusial. |
| 12 | `scripts/create-admin.mjs` | Tanpa ini tidak ada admin pertama (seed sengaja tidak membuat akun admin). |

---

## 6. Konfigurasi dan Environment Variables

Semua variabel dibaca **hanya di server** — tidak ada `NEXT_PUBLIC_*`, jadi tidak ada yang bocor ke browser. Nama variabel diambil dari `.env.local` dan kode; **nilai tidak pernah ditampilkan** di dokumen ini.

| Variabel | Fungsi | Dibaca oleh | Perilaku jika hilang |
|---|---|---|---|
| `DATABASE_URL` | Connection string PostgreSQL (production: Neon, gunakan connection string *pooled*). Satu-satunya cara aplikasi mengakses database. | `lib/db.ts`, skrip CLI (`--env-file`) | Aplikasi gagal koneksi database (semua fitur mati) |
| `ADMIN_SECRET` | Kunci rahasia untuk menandatangani cookie session admin (HMAC-SHA256). Harus kuat dan rahasia. | `app/admin/lib.ts` | **Fail closed**: login admin tidak bisa membuat session dan semua session admin dianggap tidak valid |
| `APP_URL` | Alamat dasar aplikasi (mis. domain production) untuk menyusun link absolut, khususnya link reset password. Diambil dari env, bukan Host header. | `lib/app-url.ts` via `admin/pelanggan/page.tsx` | Development: fallback `http://localhost:3000`. Production: pembuatan link reset ditolak dengan pesan jelas |
| `SMTP_HOST` | Host server SMTP (mis. server Gmail SMTP). | `lib/email.ts` (`readSmtpConfig`) | Notifikasi email dilewati (`not_configured`) — permintaan reset tetap tercatat |
| `SMTP_PORT` | Port SMTP. Port 465 = TLS langsung; port lain memakai STARTTLS. Harus angka 1–65535. | `lib/email.ts` | Sama seperti di atas; nilai non-angka ditolak (`invalid`) |
| `SMTP_USER` | Alamat email pengirim (sekaligus akun autentikasi SMTP). Harus format email valid. | `lib/email.ts` | Sama seperti di atas |
| `SMTP_PASS` | Password/secret SMTP (untuk Gmail: *App Password*, bukan password akun). | `lib/email.ts` | Sama seperti di atas |
| `ADMIN_NOTIFY_EMAIL` | Alamat email admin, **satu-satunya tujuan** notifikasi (permintaan reset password). Harus format email valid. | `lib/email.ts` | Sama seperti di atas |

Variabel tambahan yang tidak diisi manual:

| Variabel | Fungsi |
|---|---|
| `NODE_ENV` | Diset Next.js (`development` / `production` / `test`). Mempengaruhi: cookie `secure`, validasi `APP_URL` production, dan penonaktifan pengiriman email saat test. |
| `NETLIFY`, `NETLIFY_BLOBS_CONTEXT` | Diinjeksi otomatis oleh platform Netlify. Dipakai `lib/proof-storage.ts` untuk memilih penyimpanan Blobs alih-alih filesystem lokal. |

Catatan keamanan yang berlaku pada semua variabel ini (ditegakkan di `lib/email.ts` dan `app/admin/lib.ts`): nilai env **tidak pernah dicetak ke log** — error hanya dilaporkan sebagai kode/pesan singkat, dan pesan kegagalan tidak membedakan "kredensial salah" dari "server bermasalah" bila itu bisa membocorkan informasi.

---

## Lampiran: hal yang tidak bisa dipastikan dari source code

Sesuai aturan dokumentasi, hal berikut ditandai sebagai keterbatasan:

1. **`app/admin/layout.tsx`** mengekspor `instant = false` — tidak ada kode lain di project yang mengimpornya; tujuannya tidak bisa dipastikan dari source yang ada.
2. **`payment_settings.cash_expiry_hours`** tercatat di database (default 336 jam) tapi memang tidak dipakai oleh `create_order` (sudah dikonfirmasi dari schema + migration 003: expiry efektif = 7 hari sejak dibuat).
3. **`custom_uploads`** (tabel upload gambar custom + review admin) ada di schema dan `order_items.custom_upload_id`, tetapi tidak ada halaman/action aplikasi yang mengelolanya — tampaknya fitur yang dirancang tapi belum diimplementasikan di UI.
4. **`netlify.toml` tidak ada** — konfigurasi deployment (build command, env, plugin) berada di dashboard Netlify, yang tidak terbaca dari repository.
5. **`.editorconfig`** berisi aturan format bahasa C++ yang tidak relevan untuk project ini; **`.vscode/settings.json`** hanya menyetel Live Server. Keduanya kemungkinan sisa dan tidak berpengaruh pada aplikasi.
