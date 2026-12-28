# Eventra — Sistem Informasi Manajemen Event & Ticketing QR Code

**Eventra** adalah aplikasi web full-stack berbasis server-side rendering (Node.js, Express, EJS, MySQL) untuk pengelolaan acara, pemesanan e-ticket digital, penerbitan QR Code unik, validasi check-in peserta, dan pelaporan analitik penjualan serta kehadiran.

## Identitas Pengembang

- **Nama:** M Sandi Pratama
- **NPM:** 112411049
- **Proyek:** Sistem Informasi Manajemen Event, Ticketing QR Code, dan Validasi Check-in Peserta

## Fitur Utama

### 1. Autentikasi & Keamanan
- Registrasi peserta, login, dan logout dengan hash kata sandi `bcryptjs`.
- Role-based access control (`admin`, `staff`, `participant`).
- Session persisten berbasis MySQL (`express-mysql-session`) dengan cookie `httpOnly`, `sameSite=lax`, dan `secure` pada production.
- Proteksi CSRF berbasis token session (timing-safe comparison) pada seluruh form dan request `fetch` yang mengubah state.
- Content Security Policy (Helmet) ketat tanpa `'unsafe-inline'` untuk script maupun style.
- Rate limiting pada endpoint autentikasi dan pemindaian check-in.
- Penanganan `ER_DUP_ENTRY` pada registrasi paralel email duplikat.

### 2. Manajemen & Katalog Event
- CRUD event lengkap untuk Admin (termasuk tombol Edit & Hapus dengan modal konfirmasi).
- Kategori event (`Teknologi`, `Seminar`, `Workshop`, `Kreatif`, `Komunitas`, `Umum`).
- Penandaan Event Unggulan (`is_featured`) dan status aktif (`is_active`).
- Pencarian berdasarkan judul/lokasi, filter kategori, filter status kuota, dan pagination.
- Penentuan status otomatis yang konsisten: **Tersedia**, **Hampir Habis**, **Habis**, **Berakhir**, dan **Nonaktif**.
- Transaksi `SELECT ... FOR UPDATE` saat memperbarui kuota agar tidak lebih kecil dari total tiket terjual.

### 3. Pemesanan Tiket & QR Code
- Pemesanan tiket atomik menggunakan transaksi MySQL InnoDB (`beginTransaction`, `FOR UPDATE`, conditional decrement, `commit`/`rollback`).
- Retry otomatis jika terjadi collision `ticket_code` unik.
- Pembuatan QR Code format PNG Data URL (`data:image/png;base64,...`) wajib berhasil sebelum transaksi di-commit.
- Validasi otomatis format QR Code saat tiket dibuka dan regenerasi otomatis apabila ditemukan data QR lama yang rusak.
- Kalkulasi estimasi subtotal real-time pada halaman detail event.
- Pengiriman email konfirmasi e-ticket opsional melalui SMTP (`nodemailer`).

### 4. Validasi Check-in Peserta
- Pemindaian QR Code berbasis kamera (`html5-qrcode`) dan input kode tiket manual.
- Cooldown 3,5 detik per kode tiket di frontend untuk mencegah scan duplikat palsu saat QR masih di depan kamera.
- Validasi akhir tetap di backend dengan transaksi dan `FOR UPDATE`.
- Pencatatan seluruh percobaan (`success`, `duplicate`, `invalid`) beserta `attempted_code` pada tabel `check_in_logs`.
- Tampilan riwayat 10 aktivitas check-in terbaru di halaman dashboard check-in.
- Render hasil validasi menggunakan DOM API (`textContent`) untuk mencegah XSS.

### 5. Laporan & Analitik
- Ringkasan KPI: Tiket Terjual, Total Pendapatan, Sudah Check-in, Belum Hadir, dan **Tingkat Kehadiran (%)**.
- Formula: `Attendance Rate = (Total Checked-in / Total Tiket Valid) × 100%`.
- Grafik pendapatan per event dan rasio kehadiran menggunakan Chart.js berbasis data aktual database.
- Filter berdasarkan event dan rentang tanggal pembelian (`YYYY-MM-DD`).
- Ekspor CSV Penjualan & Daftar Kehadiran (UTF-8 BOM, delimiter `;`, mitigasi formula injection).
- Cetak laporan / Simpan sebagai PDF dengan layout A4.

## Teknologi yang Digunakan

- **Runtime:** Node.js >= 18.18.0
- **Backend:** Express.js 4, JavaScript
- **Template Engine:** EJS, HTML5, CSS3, Vanilla JavaScript
- **Database:** MySQL 8.x / MariaDB kompatibel (`mysql2/promise`)
- **Session Store:** `express-session`, `express-mysql-session`
- **Keamanan & Validasi:** `helmet`, `express-rate-limit`, `express-validator`, `bcryptjs`, CSRF middleware
- **QR & Email:** `qrcode`, `nodemailer`
- **Grafik & Scanner (CDN opsional):** Chart.js 4, html5-qrcode

## Struktur Folder

```text
eventra/
├── config/
│   └── db.js                   # Pool MySQL2 (+07:00 WIB & dateStrings)
├── controllers/                # Handler HTTP tipis (auth, event, ticket, checkin, report)
├── database/
│   └── schema.sql              # Schema non-destruktif (CREATE TABLE IF NOT EXISTS)
├── docs/
│   └── PRD.md                  # Dokumen spesifikasi produk
├── middleware/
│   ├── auth.js                 # requireAuth, allowRoles, redirectIfAuthenticated
│   ├── csrf.js                 # Token CSRF & timing-safe check
│   ├── errorHandler.js         # 404 & centralized error handler
│   └── validate.js             # Validasi request & safe redirect
├── public/
│   ├── css/style.css           # Design system minimalis editorial
│   ├── images/event-placeholder.svg
│   └── js/                     # app.js, checkin.js, reports.js
├── routes/                     # Definisi route + middleware + validator
├── scripts/
│   ├── initDb.js               # npm run db:init
│   └── seedDemo.js             # npm run db:seed (idempotent)
├── services/                   # Business logic & transaksi database
├── tests/
│   ├── staticCheck.js          # npm run check
│   └── unit.test.js            # npm test
├── utils/                      # date, url, csv, eventMeta, mailer
├── validators/                 # Aturan express-validator per modul
├── views/                      # Template EJS terstruktur & terformat rapi
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── server.js
```

## Relasi & Skema Database

Lima tabel utama pada `database/schema.sql`:
1. `users` (`id`, `name`, `email` UK, `password_hash`, `role`, `created_at`, `updated_at`)
2. `events` (`id`, `title`, `description`, `category`, `event_date`, `location`, `price`, `quota`, `available_quota`, `banner_url`, `is_featured`, `is_active`, `created_by` FK → `users.id`)
3. `tickets` (`id`, `ticket_code` UK, `event_id` FK → `events.id`, `user_id` FK → `users.id`, `attendee_name`, `attendee_email`, `quantity`, `total_price`, `status`, `qr_data`, `purchased_at`, `checked_in_at`)
4. `check_in_logs` (`id`, `ticket_id` FK → `tickets.id` ON DELETE SET NULL, `scanned_by` FK → `users.id`, `attempted_code`, `scan_time`, `result`, `notes`)
5. `sessions` (`session_id`, `expires`, `data`) — penyimpanan session persisten MySQL

Semua tabel dibuat menggunakan `CREATE TABLE IF NOT EXISTS` tanpa perintah `DROP TABLE`.

## Persyaratan & Instalasi Lokal

1. **Prasyarat:** Node.js `>= 18.18.0`, npm, dan MySQL 8.x / MariaDB yang sedang berjalan.
2. **Salin konfigurasi environment:**
   ```bash
   # Windows PowerShell
   Copy-Item .env.example .env
   # macOS / Linux
   cp .env.example .env
   ```
3. **Sesuaikan `.env`:** Atur `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, dan ganti `SESSION_SECRET` dengan string acak minimal 32 karakter:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. **Instal dependency:**
   ```bash
   npm install
   ```
5. **Inisialisasi database & schema (non-destruktif):**
   ```bash
   npm run db:init
   ```
6. **Isi data demo secara idempotent:**
   ```bash
   npm run db:seed
   ```
7. **Jalankan server:**
   ```bash
   # Mode development
   npm run dev
   # Mode production
   npm start
   ```
8. Buka `http://localhost:3000`.

### Perintah Tambahan

- `npm run check` — Pemeriksaan sintaks JS, path `require()`, keseimbangan tag EJS, dan audit CSP (bebas inline JS/CSS).
- `npm test` — Menjalankan unit test bawaan Node.js (timezone `Asia/Jakarta`, keamanan URL, CSV injection, status event, CSRF, format QR).

## Akun Demo

Jalankan `npm run db:seed` setelah `npm run db:init`. Password default hanya berlaku untuk akun demo yang **baru dibuat** oleh seeder (password akun yang sudah ada tidak akan ditimpa):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@eventra.test` | `Eventra123!` |
| Panitia / Staff | `staff@eventra.test` | `Eventra123!` |
| Peserta | `peserta@eventra.test` | `Eventra123!` |

## Hak Akses Setiap Role

- **Participant:** Melihat katalog & detail event, memesan tiket, melihat/mencetak e-ticket milik sendiri.
- **Staff:** Membuka halaman Validasi Check-in, memindai QR / input manual, melihat detail tiket untuk keperluan operasional.
- **Admin:** Seluruh akses manajemen event (tambah, edit, hapus, unggulan, aktif/nonaktif), validasi check-in, dan akses penuh laporan + ekspor CSV/PDF.

## Pemecahan Masalah Umum

- **Koneksi MySQL gagal:** Pastikan service MySQL/XAMPP aktif dan kredensial pada `.env` sudah benar.
- **Login demo gagal:** Pastikan `npm run db:seed` sudah dijalankan setelah `npm run db:init`.
- **Token keamanan (CSRF) tidak valid:** Muat ulang halaman agar token session diperbarui, pastikan cookie browser diizinkan.
- **Kamera scanner tidak muncul:** Gunakan browser modern pada `localhost` atau HTTPS dan izinkan akses kamera; gunakan input kode manual sebagai cadangan.
- **Grafik tidak muncul:** Periksa koneksi internet ke CDN `cdn.jsdelivr.net`.
