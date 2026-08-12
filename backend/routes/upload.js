const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

const uploadsDir = process.env.WAYPOS_DATA_DIR
  ? path.join(process.env.WAYPOS_DATA_DIR, 'uploads')
  : path.join(__dirname, '..', 'uploads');

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, crypto.randomUUID() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image files are allowed.'));
    cb(null, true);
  }
});

router.post('/', verifyToken, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image received.' });
  res.status(201).json({ url: '/uploads/' + req.file.filename });
});

module.exports = router;
