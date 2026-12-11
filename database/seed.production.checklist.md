# Checklist Data Dummy — seed.production.sql

Catatan go-live untuk seed production Neon (`database/seed.production.sql`).
Semua nilai di bawah adalah **DEMO** dari seed asli dan **wajib diperiksa /
diganti** sebelum batch diaktifkan (`status = 'open'`) untuk customer.
Identitas produk (kode, nama, label ukuran, slug kategori) sengaja dipertahankan.

## 1. Harga jenis produk (`product_types.base_price`)

| code | name | base_price (DEMO) |
|---|---|---|
| bracelet | Gelang | 0 |
| phone_strap | Strap Phone | 0 |
| keychain | Keychain | 0 |

## 2. Ukuran (`size_options`)

`price_adjustment` semua 0 (default, tidak diset eksplisit).

| product_type | label | length_mm (DEMO) | max_beads (DEMO) |
|---|---|---|---|
| bracelet | 14 cm | 140 | - |
| bracelet | 16 cm | 160 | - |
| bracelet | 18 cm | 180 | - |
| bracelet | 20 cm | 200 | - |
| phone_strap | Pendek (15 cm) | 150 | - |
| phone_strap | Sedang (20 cm) | 200 | - |
| phone_strap | Panjang (25 cm) | 250 | - |
| keychain | Mini (5 manik) | - | 5 |
| keychain | Standar (10 manik) | - | 10 |
| keychain | Panjang (15 manik) | - | 15 |

Catatan: `length_mm` / `max_beads` ikut dipakai validasi kapasitas di
`create_order` (CAPACITY_EXCEEDED) — pastikan sesuai ukuran manik fisik asli.

## 3. Manik (`beads`)

### Huruf A-Z — 26 baris (Huruf A sampai Huruf Z, label_char A..Z)

| price (DEMO) | width_mm (DEMO) | stock_qty (DEMO) |
|---|---|---|
| 1500 | 8 | 50 (per manik) |

### Pastel Polos — 4 baris

| name | color_hex | price (DEMO) | width_mm (DEMO) | stock_qty (DEMO) |
|---|---|---|---|---|
| Manik Pink Pastel | #F4A6C0 | 1000 | 6 | 100 |
| Manik Lilac | #C3A6E8 | 1000 | 6 | 100 |
| Manik Mint | #A8E6CF | 1000 | 6 | 100 |
| Manik Lemon | #F5E27A | 1000 | 6 | 100 |

### Kristal — 2 baris

| name | color_hex | price (DEMO) | width_mm (DEMO) | stock_qty (DEMO) |
|---|---|---|---|---|
| Kristal Ruby | #D6203A | 2000 | 6 | 100 |
| Kristal Sapphire | #2A5BD7 | 2000 | 6 | 100 |

Catatan: `width_mm` menentukan total panjang rangkaian untuk ukuran
berbasis `length_mm` — nilai dummy 8 mm / 6 mm ini paling kritis dicek
karena memengaruhi pesanan mana yang lolos validasi kapasitas.

## 4. Pengaturan toko (`payment_settings`, 1 baris)

| Kolom | Nilai (DEMO) | Keterangan |
|---|---|---|
| merchant_name | Studio Craft | cek nama merchant yang tampil |
| qris_image_url | '' (kosong) | WAJIB diisi via dashboard admin sebelum batch dibuka |
| qris_expiry_hours | 24 (default) | catat: create_order versi schema.sql memakai ini hanya sebagai fallback — setelah migration 003, expiry efektif = created_at + 7 hari |
| cash_expiry_hours | 336 (default) | tercatat, belum dipakai create_order |

## 5. Batch pre-order (`preorder_batches`, 1 baris)

| Kolom | Nilai |
|---|---|
| name | DRAFT - DATA DEMO - BELUM SIAP UNTUK CUSTOMER |
| status | `draft` — create_order menolak (BATCH_CLOSED); aktifkan manual via dashboard setelah semua nilai di atas diganti |
| open_at / close_at | relatif waktu eksekusi seed (-1 hari / +30 hari) — perbarui saat mengaktifkan |
| estimated_ready_at | current_date + 45 — perbarui |

## Yang sengaja TIDAK ada dalam seed

- Akun admin (buat via `scripts/create-admin.mjs` dengan password prompt tersembunyi).
- Akun customer, session, token reset password, permintaan reset.
- Pesanan, order item, pembayaran, log status, upload custom.

## Langkah sebelum go-live

1. Ganti semua harga, stok, lebar manik, dan kapasitas ukuran di atas dengan data asli (dashboard admin atau UPDATE SQL).
2. Isi `qris_image_url` dan `instructions` di `payment_settings`.
3. Buat / aktifkan batch sungguhan melalui dashboard admin (jangan pakai batch demo ini; bisa dihapus setelah digantikan).
4. Buat akun admin pertama via `scripts/create-admin.mjs`.
