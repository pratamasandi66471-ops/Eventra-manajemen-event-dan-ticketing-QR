# Panduan Demo Eventra

> **Peringatan:** Akun demo dan data uji coba hanya untuk lingkungan lokal atau presentasi UAS. Wajib dihapus atau ganti password sebelum deploy publik.

## Kredensial akun demo

| Role | Email | Password Default | Fungsi Utama |
|---|---|---|---|
| Admin | `admin@eventra.test` | `Eventra123!` | Mengelola event, laporan, dan administrasi |
| Staff | `staff@eventra.test` | `Eventra123!` | Check-in tiket dan pemindaian QR |
| Peserta | `peserta@eventra.test` | `Eventra123!` | Melihat event dan memiliki tiket demo |

## Menjalankan inisialisasi dan seed

Pastikan MySQL/MariaDB aktif dan konfigurasi `.env` sudah mengarah ke database yang benar.

```bash
npm run db:init
npm run db:seed
```

Perintah tersebut menjalankan `node scripts/initDb.js` dan `node scripts/seedDemo.js`. Seeder menggunakan `bcryptjs` untuk membuat `password_hash` yang valid; jangan membuat hash demo manual dengan teks biasa.

## Query SQL praktis

Jalankan query pada database Eventra menggunakan phpMyAdmin atau MySQL CLI.

### Melihat daftar user dan provider login

```sql
SELECT id, name, email, role, auth_provider, provider_id,
       CASE WHEN password_hash IS NULL THEN 'OAuth' ELSE 'Lokal' END AS jenis_login
FROM users
ORDER BY id;
```

Nilai `auth_provider` yang didukung adalah `local`, `google`, `github`, dan `discord`.

### Mengubah role user

```sql
-- Contoh: ubah peserta menjadi staff
UPDATE users
SET role = 'staff'
WHERE email = 'peserta@eventra.test';

-- Contoh: ubah peserta menjadi admin
UPDATE users
SET role = 'admin'
WHERE email = 'peserta@eventra.test';
```

Periksa kembali akun sebelum mengubah role dan jangan menimpa akun admin/staff secara sembarangan.

### Menghapus akun demo atau akun uji coba OAuth

```sql
-- Tinjau dulu akun yang akan dihapus.
SELECT id, name, email, role, auth_provider, provider_id
FROM users
WHERE email IN (
  'admin@eventra.test',
  'staff@eventra.test',
  'peserta@eventra.test'
)
   OR auth_provider IN ('google', 'github', 'discord');

-- EKSEKUSI HANYA SETELAH VERIFIKASI.
-- Hapus akun demo yang tidak lagi memiliki data terkait.
DELETE FROM users
WHERE email IN (
  'admin@eventra.test',
  'staff@eventra.test',
  'peserta@eventra.test'
);
```

Jika akun memiliki tiket atau event terkait, MySQL dapat menolak penghapusan karena foreign key. Hapus atau pindahkan data terkait secara terkontrol terlebih dahulu. Untuk akun OAuth uji coba, gunakan filter yang spesifik agar tidak menghapus akun produksi:

```sql
DELETE FROM users
WHERE auth_provider = 'google'
  AND email LIKE '%@example.test';
```

Sesuaikan provider dan pola email dengan akun uji coba yang benar-benar dimaksud.

### Melihat dan mereset data event/tiket uji coba

```sql
-- LIHAT saja: daftar event dan tiket uji coba
SELECT e.id, e.title, e.event_date, e.created_by,
       t.id AS ticket_id, t.ticket_code, t.status
FROM events e
LEFT JOIN tickets t ON t.event_id = e.id
WHERE e.title LIKE '%Demo%'
   OR t.ticket_code LIKE 'EVT-DEMO-%';
```

```sql
-- RESET hanya untuk data uji coba yang ditandai demo.
-- Pastikan judul/kode benar sebelum menjalankan.
START TRANSACTION;

DELETE cl
FROM check_in_logs cl
JOIN tickets t ON t.id = cl.ticket_id
WHERE t.ticket_code LIKE 'EVT-DEMO-%';

DELETE FROM tickets
WHERE ticket_code LIKE 'EVT-DEMO-%';

DELETE FROM events
WHERE title LIKE '%Demo%';

ROLLBACK; -- Ganti dengan COMMIT hanya setelah verifikasi data dan dampaknya.
```

Komentar `ROLLBACK` sengaja dipertahankan sebagai pengaman. Jangan menjalankan reset dengan `COMMIT` sebelum memeriksa data yang terpilih.

## Akun lokal vs OAuth

- Akun lokal memiliki `password_hash` terisi dan dapat masuk menggunakan email/password.
- Akun OAuth memiliki `password_hash = NULL`; identitasnya diikat melalui `auth_provider` dan `provider_id`.
- Akun OAuth yang baru memiliki `role = 'participant'`.
