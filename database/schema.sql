-- Eventra Database Schema (Non-Destructive & Idempotent)
-- Tidak menghapus tabel atau data yang sudah ada.
-- Jalankan melalui: npm run db:init

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NULL,
  auth_provider VARCHAR(20) NOT NULL DEFAULT 'local',
  provider_id VARCHAR(191) NULL,
  avatar_url VARCHAR(500) NULL,
  role ENUM('admin', 'staff', 'participant') NOT NULL DEFAULT 'participant',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_provider (auth_provider, provider_id),
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  category VARCHAR(60) NOT NULL DEFAULT 'Umum',
  event_date DATETIME NOT NULL,
  location VARCHAR(180) NOT NULL,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0,
  quota INT UNSIGNED NOT NULL,
  available_quota INT UNSIGNED NOT NULL,
  banner_url VARCHAR(500) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_events_creator
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_event_quota CHECK (available_quota <= quota),
  CONSTRAINT chk_event_price CHECK (price >= 0),
  INDEX idx_events_date (event_date),
  INDEX idx_events_category (category),
  INDEX idx_events_active_featured (is_active, is_featured, event_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_code VARCHAR(40) NOT NULL,
  event_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  attendee_name VARCHAR(120) NOT NULL,
  attendee_email VARCHAR(160) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  total_price DECIMAL(12, 2) NOT NULL,
  status ENUM('pending', 'paid', 'checked_in', 'cancelled') NOT NULL DEFAULT 'pending',
  payment_status ENUM('free','pending','paid','failed','expired') NOT NULL DEFAULT 'free',
  amount INT UNSIGNED NOT NULL DEFAULT 0,
  payment_order_id VARCHAR(100) NULL,
  snap_token VARCHAR(255) NULL,
  payment_method VARCHAR(50) NULL,
  paid_at DATETIME NULL,
  qr_data MEDIUMTEXT NULL,
  purchased_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checked_in_at DATETIME NULL,
  UNIQUE KEY uq_tickets_code (ticket_code),
  UNIQUE KEY uq_tickets_order_id (payment_order_id),
  CONSTRAINT fk_tickets_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_tickets_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_tickets_quantity CHECK (quantity >= 1),
  INDEX idx_tickets_event_status (event_id, status),
  INDEX idx_tickets_user_purchased (user_id, purchased_at),
  INDEX idx_tickets_purchased (purchased_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS check_in_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_id BIGINT UNSIGNED NULL,
  scanned_by BIGINT UNSIGNED NOT NULL,
  attempted_code VARCHAR(40) NULL,
  scan_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  result ENUM('success', 'duplicate', 'invalid') NOT NULL,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_logs_ticket
    FOREIGN KEY (ticket_id) REFERENCES tickets(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_logs_staff
    FOREIGN KEY (scanned_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_logs_time (scan_time),
  INDEX idx_logs_result (result),
  INDEX idx_logs_ticket (ticket_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  expires INT(11) UNSIGNED NOT NULL,
  data MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
