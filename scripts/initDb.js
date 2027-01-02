require('dotenv').config();
process.env.TZ = process.env.TZ || 'Asia/Jakarta';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function ensureColumnExists(connection, tableName, columnName, definition) {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName]
  );

  if (rows.length === 0) {
    await connection.query(
      `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`
    );
  }
}

async function ensureIndexExists(connection, tableName, indexName, indexDefinition) {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?
     LIMIT 1`,
    [tableName, indexName]
  );

  if (rows.length === 0) {
    await connection.query(
      `ALTER TABLE \`${tableName}\` ADD UNIQUE INDEX \`${indexName}\` ${indexDefinition}`
    );
  }
}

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

    await connection.query(
      'ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL'
    );
    await ensureColumnExists(
      connection,
      'users',
      'auth_provider',
      "VARCHAR(20) NOT NULL DEFAULT 'local'"
    );
    await ensureColumnExists(
      connection,
      'users',
      'provider_id',
      'VARCHAR(191) NULL'
    );
    await ensureColumnExists(
      connection,
      'users',
      'avatar_url',
      'VARCHAR(500) NULL'
    );
    await ensureIndexExists(
      connection,
      'users',
      'uq_users_provider',
      '(auth_provider, provider_id)'
    );

    await ensureColumnExists(
      connection,
      'tickets',
      'payment_status',
      "ENUM('free','pending','paid','failed','expired') NOT NULL DEFAULT 'free'"
    );
    await ensureColumnExists(
      connection,
      'tickets',
      'amount',
      'INT UNSIGNED NOT NULL DEFAULT 0'
    );
    await ensureColumnExists(
      connection,
      'tickets',
      'payment_order_id',
      'VARCHAR(100) NULL'
    );
    await ensureColumnExists(
      connection,
      'tickets',
      'snap_token',
      'VARCHAR(255) NULL'
    );
    await ensureColumnExists(
      connection,
      'tickets',
      'payment_method',
      'VARCHAR(50) NULL'
    );
    await ensureColumnExists(
      connection,
      'tickets',
      'paid_at',
      'DATETIME NULL'
    );
    await ensureIndexExists(
      connection,
      'tickets',
      'uq_tickets_order_id',
      '(payment_order_id)'
    );

    await connection.query(
      `CREATE TABLE IF NOT EXISTS notifications (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        type ENUM('info','success','warning','payment','checkin') NOT NULL DEFAULT 'info',
        title VARCHAR(140) NOT NULL,
        message VARCHAR(500) NOT NULL,
        link_url VARCHAR(255) NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_notifications_user
          FOREIGN KEY (user_id) REFERENCES users(id)
          ON UPDATE CASCADE ON DELETE CASCADE,
        INDEX idx_notifications_user_read (user_id, is_read, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    console.log('[db:init] Schema Eventra berhasil diinisialisasi tanpa menghapus data yang ada.');
  } finally {
    await connection.end();
  }
}

initDatabase().catch((error) => {
  console.error('[db:init] Gagal menginisialisasi database:', error.message);
  process.exit(1);
});
