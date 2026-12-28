const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const uploadDir = path.join(__dirname, '..', 'public', 'uploads', 'events');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => {
    const extensions = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp'
    };
    const extension = extensions[file.mimetype];
    callback(null, `${crypto.randomBytes(8).toString('hex')}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      const error = new Error('Format banner harus JPG, PNG, atau WEBP.');
      error.code = 'INVALID_FILE_TYPE';
      return callback(error);
    }
    return callback(null, true);
  }
});

function uploadBanner(req, res, next) {
  upload.single('banner_file')(req, res, (error) => {
    if (!error) {
      if (req.file) {
        req.body.banner_url = `/uploads/events/${req.file.filename}`;
      }
      return next();
    }

    let message = 'Banner gagal diunggah. Silakan coba lagi.';
    if (error.code === 'LIMIT_FILE_SIZE') {
      message = 'Ukuran banner maksimal 2 MB.';
    } else if (error.code === 'INVALID_FILE_TYPE') {
      message = error.message;
    }

    req.flash('error', message);
    const redirectPath = req.params.id
      ? `/events/${req.params.id}/edit`
      : '/events/new';
    return res.redirect(redirectPath);
  });
}

module.exports = { uploadBanner };
