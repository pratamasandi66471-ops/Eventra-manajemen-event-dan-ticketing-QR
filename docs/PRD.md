# Product Requirements Document (PRD)

## 1. Ringkasan Produk
**Eventra** adalah aplikasi web untuk mengelola event, pemesanan tiket digital, penerbitan QR Code, validasi check-in peserta, dan pelaporan penjualan/kehadiran. Aplikasi dibangun menggunakan JavaScript full-stack: Node.js, Express.js, EJS, dan MySQL.

**Pemilik proyek:** M Sandi Pratama  
**NPM:** 112411049  
**Judul:** Sistem Informasi Manajemen Event, Ticketing QR Code, dan Validasi Check-in Peserta.

### Tujuan
- Memusatkan data event dan kuota tiket.
- Menyederhanakan pemesanan tiket oleh peserta.
- Menghasilkan identitas tiket digital yang unik melalui QR Code.
- Mempercepat validasi kehadiran dan mencegah penggunaan tiket berulang.
- Menyediakan laporan penjualan serta check-in yang dapat difilter dan dicetak.

### Ruang Lingkup
Termasuk autentikasi berbasis role, CRUD event, pemesanan dan simulasi pembayaran, QR Code, scan kamera/input manual, pencatatan log, dan laporan. Integrasi payment gateway, refund otomatis, multi-tenant, dan aplikasi mobile native berada di luar ruang lingkup. Pengiriman e-ticket melalui SMTP tersedia sebagai fitur opsional.

## 2. User Roles
| Role | Hak akses |
|---|---|
| Admin | Mengelola event (CRUD), melihat laporan/filter/cetak, melakukan check-in, melihat event. |
| Panitia / Staff | Membuka scanner, memvalidasi QR atau kode tiket, melihat hasil validasi. |
| Peserta | Registrasi/login, melihat event, memesan tiket, melihat dan mencetak tiket sendiri. |

Role ditetapkan oleh sistem. Registrasi publik selalu menghasilkan role `participant`; role admin/staff dibuat melalui database oleh pengelola.

## 3. Functional Requirements
1. **FR-01 Authentication:** registrasi peserta, login, logout, hash password bcrypt, session login.
2. **FR-02 Authorization:** middleware membatasi route berdasarkan role.
3. **FR-03 Event:** admin dapat menambah, melihat, mengubah, dan menghapus event yang belum memiliki tiket.
4. **FR-04 Ticket booking:** peserta memilih kuantitas 1–10; sistem memvalidasi kuota dan tanggal event.
5. **FR-05 Quota integrity:** pemesanan mengunci baris event dengan `SELECT ... FOR UPDATE`, mengurangi kuota dalam transaksi, lalu commit/rollback.
6. **FR-06 Payment simulation:** untuk demo UAS, pemesanan dianggap dibayar setelah konfirmasi simulasi dan status disimpan `paid`. Tidak ada transaksi uang nyata.
7. **FR-07 QR generation:** setiap tiket `paid` memiliki QR berisi `ticket_code` unik.
8. **FR-08 Check-in:** admin/staff dapat scan kamera atau input manual. Hanya tiket `paid` yang diterima; tiket yang telah `checked_in` ditolak sebagai duplicate.
9. **FR-09 Audit log:** setiap percobaan scan dicatat sebagai `success`, `duplicate`, atau `invalid` beserta petugas dan waktu.
10. **FR-10 Reporting:** admin dapat filter event dan tanggal pembelian; laporan merangkum unit tiket, pendapatan, unit check-in, dan belum hadir; dapat dicetak / Save as PDF.

## 4. Non-Functional Requirements
- **Security:** bcrypt password hashing, parameterized SQL, session cookie httpOnly/sameSite, role authorization, Helmet CSP, rate limiting, validasi input server-side, dan CSV formula-injection mitigation.
- **Consistency:** transaksi InnoDB dan row-level lock untuk kuota serta check-in.
- **Usability:** antarmuka light theme, navigasi sederhana, pesan hasil validasi eksplisit.
- **Responsive:** layout desktop/mobile; scanner menyesuaikan lebar layar.
- **Performance:** MySQL connection pool dan indeks pada email, ticket_code, event/status, dan timestamp.
- **Maintainability:** pemisahan routes, controllers, middleware, config, views, dan public assets.
- **Compatibility:** Node.js 18.18+, MySQL 8+, browser modern.

## 5. Aturan Bisnis
- Kuota tersedia = total kuota − jumlah unit tiket yang sudah dipesan (paid/checked-in).
- Satu pemesanan membuat satu record tiket dengan `quantity` sesuai jumlah unit yang dibeli.
- Total harga = harga event × quantity.
- QR berisi kode tiket unik; data peserta tidak ditanamkan ke QR.
- Check-in mengubah status `paid` menjadi `checked_in` dan mengisi `checked_in_at`.
- Scan ulang tiket checked-in menghasilkan `duplicate`; kode tidak ditemukan/status selain paid menghasilkan `invalid`.
- Laporan menghitung unit tiket, bukan jumlah baris transaksi.

## 6. Arsitektur
- **Presentation:** EJS server-rendered views, CSS responsive, browser JavaScript, html5-qrcode.
- **Application:** Express routes dan controllers; middleware auth/role.
- **Data:** MySQL 8 dengan empat tabel relasional: users, events, tickets, check_in_logs.
- **QR:** package `qrcode` menghasilkan data URL PNG yang disimpan pada `tickets.qr_data`.
- **Session:** express-session (store default MemoryStore untuk demo lokal; produksi wajib memakai persistent session store).

## 7. Relasi Database
- `users (1) — (N) events` melalui `events.created_by`.
- `users (1) — (N) tickets` melalui `tickets.user_id`.
- `events (1) — (N) tickets` melalui `tickets.event_id`.
- `tickets (1) — (N) check_in_logs` melalui `check_in_logs.ticket_id`.
- `users (1) — (N) check_in_logs` melalui `check_in_logs.scanned_by`.

## 8. Kriteria Penerimaan / UAT
- Registrasi dan login peserta berhasil; password tidak disimpan plaintext.
- Admin dapat membuat event dan kuota tampil benar.
- Pemesanan mengurangi kuota sesuai quantity dan tidak dapat membuat kuota negatif.
- QR muncul pada tiket paid dan dapat dipindai.
- Scan pertama tiket paid sukses; scan kedua menghasilkan duplicate.
- Kode tidak dikenal menghasilkan invalid dan tetap tercatat di log.
- Filter laporan event/tanggal mengubah data tabel dan ringkasan.
- Print preview menampilkan laporan tanpa navigasi dan tombol filter.
- Tampilan dapat digunakan pada viewport mobile.

## 9. Catatan Implementasi UAS & Portfolio
- Pembayaran pada versi ini adalah **simulasi**, bukan bukti transaksi keuangan.
- `window.print()` membuka dialog cetak browser; pilih **Save as PDF** untuk menyimpan PDF.
- Export CSV mengikuti filter yang sedang dipilih.
- SMTP bersifat opsional dan dapat dikonfigurasi melalui `.env`; email dilewati jika kredensial kosong.
- Helmet CSP mengizinkan aset Chart.js CDN dan script aplikasi. Inline script/style masih diizinkan untuk kompatibilitas template saat ini; hardening berikutnya dapat memindahkan inline code ke file eksternal atau nonce.
- Rate limiting diterapkan pada login, registrasi, dan check-in.
- Session default menggunakan MemoryStore untuk demo lokal. Untuk deployment publik, gunakan persistent session store, CSRF protection, HTTPS, secret kuat, payment gateway resmi, dan verifikasi webhook sebelum status tiket menjadi `paid`.
