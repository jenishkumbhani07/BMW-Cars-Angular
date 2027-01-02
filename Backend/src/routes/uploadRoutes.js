const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const router = express.Router();

const imagesDir = path.join(__dirname, '..', '..', 'uploads', 'images');
fs.mkdirSync(imagesDir, { recursive: true });

const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(imagesDir, { recursive: true });
    cb(null, imagesDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base =
      path
        .basename(file.originalname || 'bmw-image', ext)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'bmw-image';
    cb(null, `${Date.now()}-${base}${ext}`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_EXTS.has(ext) && (!file.mimetype || file.mimetype.startsWith('image/'))) {
      return cb(null, true);
    }
    return cb(new Error('Only JPG, JPEG, PNG, WEBP, and AVIF image files are allowed.'));
  },
});

// @desc    Upload a car image to /uploads/images/
// @route   POST /api/upload/image
router.post('/image', (req, res) => {
  const uploader = uploadImage.single('image');
  uploader(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Image file exceeds the 10MB upload limit.' });
      }
      return res.status(400).json({ message: err.message || 'Invalid image upload.' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided.' });
    }
    const imageUrl = `/uploads/images/${req.file.filename}`;
    res.status(201).json({
      message: 'Image uploaded successfully',
      imageUrl,
      filename: req.file.filename,
      size: req.file.size,
    });
  });
});

module.exports = router;
