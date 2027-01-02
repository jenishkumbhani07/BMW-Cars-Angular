const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const Car = require('../models/Car');
const { protect, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const modelsDir = path.join(__dirname, '..', '..', 'uploads', 'models');
fs.mkdirSync(modelsDir, { recursive: true });

const modelStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(modelsDir, { recursive: true });
    cb(null, modelsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base =
      path
        .basename(file.originalname || 'bmw-model', ext)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'bmw-model';
    cb(null, `${base}-${Date.now()}${ext}`);
  },
});

const uploadModel = multer({
  storage: modelStorage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.glb' || ext === '.gltf') {
      return cb(null, true);
    }
    return cb(new Error('Only .glb and .gltf 3D model files are allowed.'));
  },
});

const handleModelUpload = (req, res, next) => {
  const uploader = uploadModel.fields([
    { name: 'model3d', maxCount: 1 },
    { name: 'model3dFile', maxCount: 1 },
  ]);
  uploader(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: '3D model file exceeds the 500MB upload limit.' });
    }
    return res.status(400).json({ message: err.message || 'Invalid 3D model upload.' });
  });
};

const getUploadedModelUrl = (req) => {
  const uploaded =
    req.file ||
    (req.files && req.files.model3d && req.files.model3d[0]) ||
    (req.files && req.files.model3dFile && req.files.model3dFile[0]);
  return uploaded ? `/uploads/models/${uploaded.filename}` : null;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/cars
router.get('/', async (req, res, next) => {
  try {
    const { search, category, featured, sort } = req.query;
    const filter = {};

    if (category && category !== 'All') {
      const categoryMap = {
        'X-Series SUV': 'SUV',
        'i-Series Electric': 'Electric',
      };
      filter.category = categoryMap[category] || category;
    }

    if (featured === 'true') {
      filter.featured = true;
    }

    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [{ name: rx }, { series: rx }, { category: rx }, { fuelType: rx }];
    }

    const sortMap = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      hp_desc: { horsepower: -1 },
      name_asc: { name: 1 },
      newest: { createdAt: -1 },
    };
    const sortQuery =
      featured === 'true'
        ? { spotlightOrder: 1, createdAt: 1 }
        : sortMap[sort] || { featured: -1, spotlightOrder: 1, price: 1 };

    const cars = await Car.find(filter).sort(sortQuery);
    res.json(cars);
  } catch (error) {
    next(error);
  }
});

// GET /api/cars/:id
router.get('/:id', async (req, res, next) => {
  try {
    const car = await Car.findById(req.params.id);
    if (!car) {
      return res.status(404).json({ message: 'BMW model not found.' });
    }
    res.json(car);
  } catch (error) {
    next(error);
  }
});

// PUT /api/cars/spotlight/order (Admin only)
router.put('/spotlight/order', protect, requireAdmin, async (req, res, next) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.map((id) => String(id)).filter(Boolean)
      : null;
    if (!orderedIds) {
      return res.status(400).json({ message: 'orderedIds array is required.' });
    }
    if (orderedIds.length) {
      await Car.bulkWrite(
        orderedIds.map((id, idx) => ({
          updateOne: {
            filter: { _id: id },
            update: { $set: { featured: true, spotlightOrder: idx + 1 } },
          },
        }))
      );
    }
    await Car.updateMany(
      orderedIds.length ? { _id: { $nin: orderedIds } } : {},
      { $set: { featured: false, spotlightOrder: 0 } }
    );
    const cars = await Car.find({}).sort({ spotlightOrder: 1, createdAt: 1 });
    res.json({ message: 'Spotlight order updated.', cars });
  } catch (error) {
    next(error);
  }
});

// POST /api/cars (Admin only, supports optional .glb/.gltf upload)
router.post('/', protect, requireAdmin, handleModelUpload, async (req, res, next) => {
  try {
    const {
      name,
      series,
      category,
      price,
      fuelType,
      transmission,
      horsepower,
      image,
      model3dUrl,
      description,
      stock,
      featured,
      spotlightOrder,
      acceleration,
      efficiency,
    } = req.body;

    const uploadedModelUrl = getUploadedModelUrl(req);
    const car = await Car.create({
      name,
      series,
      category,
      price: Number(price),
      fuelType,
      transmission,
      horsepower: Number(horsepower),
      image: image || '/images/bmw-7-series.jpg',
      model3dUrl: uploadedModelUrl !== null ? uploadedModelUrl : String(model3dUrl || '').trim(),
      description,
      stock: stock !== undefined ? Number(stock) : 5,
      featured: Boolean(featured),
      spotlightOrder: spotlightOrder !== undefined ? Math.max(0, Number(spotlightOrder) || 0) : 0,
      acceleration: acceleration || '',
      efficiency: efficiency || '',
    });

    res.status(201).json(car);
  } catch (error) {
    next(error);
  }
});

// PUT /api/cars/:id (Admin only, supports optional .glb/.gltf upload)
router.put('/:id', protect, requireAdmin, handleModelUpload, async (req, res, next) => {
  try {
    const allowedFields = [
      'name',
      'series',
      'category',
      'price',
      'fuelType',
      'transmission',
      'horsepower',
      'image',
      'model3dUrl',
      'description',
      'stock',
      'featured',
      'spotlightOrder',
      'acceleration',
      'efficiency',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (field === 'price' || field === 'horsepower' || field === 'stock') {
          updates[field] = Number(req.body[field]);
        } else if (field === 'spotlightOrder') {
          updates[field] = Math.max(0, Number(req.body[field]) || 0);
        } else if (field === 'featured') {
          updates[field] = Boolean(req.body[field]);
        } else {
          updates[field] = req.body[field];
        }
      }
    }
    const uploadedModelUrl = getUploadedModelUrl(req);
    if (uploadedModelUrl !== null) {
      updates.model3dUrl = uploadedModelUrl;
    }

    const car = await Car.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!car) {
      return res.status(404).json({ message: 'BMW model not found.' });
    }
    res.json(car);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/cars/:id (Admin only)
router.delete('/:id', protect, requireAdmin, async (req, res, next) => {
  try {
    const car = await Car.findByIdAndDelete(req.params.id);
    if (!car) {
      return res.status(404).json({ message: 'BMW model not found.' });
    }
    res.json({ message: `${car.name} removed from fleet.`, id: car._id });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
