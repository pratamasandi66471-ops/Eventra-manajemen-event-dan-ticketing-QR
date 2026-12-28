require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Jakarta';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function initDatabase() {
  const dbName = process.env.DB_NAME || 'eventra_db';
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Nama database "${dbName}" tidak valid. Gunakan huruf, angka, atau underscore.`);
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    timezone: '+07:00',
    charset: 'utf8mb4'
  });

  try {
    console.log(`[db:init] Memastikan database "${dbName}" tersedia...`);
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${dbName}\``);
    await connection.query("SET time_zone = '+07:00'");

    const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await connection.query(schemaSql);

    console.log('[db:init] Schema Eventra berhasil diinisialisasi tanpa menghapus data yang ada.');
  } finally {
    await connection.end();
  }
}

initDatabase().catch((error) => {
  console.error('[db:init] Gagal menginisialisasi database:', error.message);
  process.exit(1);
});
