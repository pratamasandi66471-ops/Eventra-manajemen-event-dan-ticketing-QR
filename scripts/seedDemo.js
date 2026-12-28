require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Jakarta';

const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { generateQrAssets, isValidQrDataUrl } = require('../services/qrService');

const DEMO_USERS = [
  { name: 'Administrator Eventra', email: 'admin@eventra.test', role: 'admin' },
  { name: 'Panitia Check-in', email: 'staff@eventra.test', role: 'staff' },
  { name: 'Peserta Demo', email: 'peserta@eventra.test', role: 'participant' }
];

const DEMO_EVENTS = [
  {
    title: 'Web Technology Summit 2027',
    description:
      'Seminar dan sesi diskusi teknis seputar arsitektur aplikasi web modern, keamanan backend, dan optimasi performa.',
    category: 'Teknologi',
    event_date: '2027-02-20 09:00:00',
    location: 'Aula Kampus, Serang',
    price: 75000,
    quota: 150,
    banner_url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200',
    is_featured: 1,
    is_active: 1
  },
  {
    title: 'Creative Digital Festival 2027',
    description:
      'Pertemuan komunitas desain antarmuka, rekayasa perangkat lunak, dan kreator digital lintas disiplin.',
    category: 'Kreatif',
    event_date: '2027-03-14 08:30:00',
    location: 'Convention Hall, Banten',
    price: 50000,
    quota: 200,
    banner_url: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=1200',
    is_featured: 0,
    is_active: 1
  },
  {
    title: 'Workshop Keamanan Aplikasi Web',
    description:
      'Praktik langsung pencegahan SQL Injection, XSS, CSRF, dan manajemen transaksi database InnoDB.',
    category: 'Workshop',
    event_date: '2027-04-05 13:00:00',
    location: 'Lab Komputer Terpadu, Serang',
    price: 0,
    quota: 40,
    banner_url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=1200',
    is_featured: 0,
    is_active: 1
  }
];

async function upsertDemoUsers() {
  const passwordHash = await bcrypt.hash('Eventra123!', 12);
  const userIds = {};

  for (const user of DEMO_USERS) {
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [user.email]);
    if (existing.length) {
      // Idempotent & aman: tidak menimpa password atau data akun yang sudah ada
      userIds[user.role] = existing[0].id;
      console.log(`[db:seed] Akun "${user.email}" sudah ada (dilewati).`);
    } else {
      const [inserted] = await pool.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [user.name, user.email, passwordHash, user.role]
      );
      userIds[user.role] = inserted.insertId;
      console.log(`[db:seed] Akun demo "${user.email}" (${user.role}) berhasil dibuat.`);
    }
  }

  return userIds;
}

async function upsertDemoEvents(adminId) {
  const eventIds = {};

  for (const ev of DEMO_EVENTS) {
    const [existing] = await pool.query('SELECT id FROM events WHERE title = ?', [ev.title]);
    if (existing.length) {
      eventIds[ev.title] = existing[0].id;
      console.log(`[db:seed] Event "${ev.title}" sudah ada (dilewati).`);
    } else {
      const [inserted] = await pool.query(
        `INSERT INTO events
           (title, description, category, event_date, location, price, quota, available_quota, banner_url, is_featured, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ev.title,
          ev.description,
          ev.category,
          ev.event_date,
          ev.location,
          ev.price,
          ev.quota,
          ev.quota,
          ev.banner_url,
          ev.is_featured,
          ev.is_active,
          adminId
        ]
      );
      eventIds[ev.title] = inserted.insertId;
      console.log(`[db:seed] Event demo "${ev.title}" berhasil dibuat.`);
    }
  }

  return eventIds;
}

async function seedDemoTickets(eventId, participantId, staffId) {
  const demoTickets = [
    {
      ticket_code: 'EVT-DEMO-0001',
      quantity: 2,
      total_price: 150000,
      status: 'paid',
      checked_in_at: null
    },
    {
      ticket_code: 'EVT-DEMO-0002',
      quantity: 1,
      total_price: 75000,
      status: 'checked_in',
      checked_in_at: '2026-12-11 09:30:00'
    }
  ];

  for (const tk of demoTickets) {
    const [existing] = await pool.query(
      'SELECT id, qr_data FROM tickets WHERE ticket_code = ?',
      [tk.ticket_code]
    );

    if (existing.length) {
      // Perbaiki hanya jika tiket demo lama memiliki qr_data bukan data URL gambar
      if (tk.status === 'paid' && !isValidQrDataUrl(existing[0].qr_data)) {
        const { qrData } = await generateQrAssets(tk.ticket_code);
        await pool.query('UPDATE tickets SET qr_data = ? WHERE id = ?', [qrData, existing[0].id]);
        console.log(`[db:seed] QR Code tiket demo "${tk.ticket_code}" diperbaiki ke format PNG Data URL.`);
      } else {
        console.log(`[db:seed] Tiket demo "${tk.ticket_code}" sudah ada (dilewati).`);
      }
      continue;
    }

    const { qrData } = await generateQrAssets(tk.ticket_code);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [quotaUpdate] = await connection.query(
        'UPDATE events SET available_quota = available_quota - ? WHERE id = ? AND available_quota >= ?',
        [tk.quantity, eventId, tk.quantity]
      );
      if (quotaUpdate.affectedRows !== 1) {
        await connection.rollback();
        console.log(`[db:seed] Kuota event tidak cukup untuk tiket demo "${tk.ticket_code}" (dilewati).`);
        continue;
      }

      const [inserted] = await connection.query(
        `INSERT INTO tickets
           (ticket_code, event_id, user_id, attendee_name, attendee_email, quantity, total_price, status, qr_data, checked_in_at)
         VALUES (?, ?, ?, 'Peserta Demo', 'peserta@eventra.test', ?, ?, ?, ?, ?)`,
        [tk.ticket_code, eventId, participantId, tk.quantity, tk.total_price, tk.status, qrData, tk.checked_in_at]
      );

      if (tk.status === 'checked_in') {
        await connection.query(
          `INSERT INTO check_in_logs (ticket_id, scanned_by, attempted_code, result, notes, scan_time)
           VALUES (?, ?, ?, 'success', 'Check-in demo awal', ?)`,
          [inserted.insertId, staffId, tk.ticket_code, tk.checked_in_at]
        );
      }

      await connection.commit();
      console.log(`[db:seed] Tiket demo "${tk.ticket_code}" (${tk.status}) berhasil dibuat dengan QR valid.`);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}

async function runSeed() {
  try {
    const userIds = await upsertDemoUsers();
    const eventIds = await upsertDemoEvents(userIds.admin);
    const primaryEventId = eventIds['Web Technology Summit 2027'];
    if (primaryEventId) {
      await seedDemoTickets(primaryEventId, userIds.participant, userIds.staff);
    }
    console.log('[db:seed] Selesai. Password akun demo (untuk akun baru): Eventra123!');
  } catch (error) {
    console.error('[db:seed] Gagal menjalankan seeder:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runSeed();
