const express = require('express');
const TestDrive = require('../models/TestDrive');
const Car = require('../models/Car');
const { protect, optionalAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const ALLOWED_STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];

// POST /api/test-drives (Public or Authenticated)
router.post('/', optionalAuth, async (req, res, next) => {
  try {
    const { userName, email, phone, carId, preferredDate, hub } = req.body;

    if (!userName || !email || !phone || !carId || !preferredDate || !hub) {
      return res.status(400).json({ message: 'All test drive booking fields are required.' });
    }

    const car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({ message: 'Selected BMW model not found.' });
    }

    const parsedDate = new Date(preferredDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: 'Please provide a valid preferred date.' });
    }

    const booking = await TestDrive.create({
      userId: req.user ? req.user._id : null,
      userName: String(userName).trim(),
      email: String(email).toLowerCase().trim(),
      phone: String(phone).trim(),
      carId: car._id,
      carName: car.name,
      preferredDate: parsedDate,
      hub: String(hub).trim(),
      status: 'Pending',
    });

    res.status(201).json(booking);
  } catch (error) {
    next(error);
  }
});

// GET /api/test-drives/my (Authenticated User)
router.get('/my', protect, async (req, res, next) => {
  try {
    const bookings = await TestDrive.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('carId', 'name series category image price');
    res.json(bookings);
  } catch (error) {
    next(error);
  }
});

// GET /api/test-drives (Admin only)
router.get('/', protect, requireAdmin, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'All') {
      filter.status = req.query.status;
    }
    const bookings = await TestDrive.find(filter)
      .sort({ createdAt: -1 })
      .populate('carId', 'name series category image');
    res.json(bookings);
  } catch (error) {
    next(error);
  }
});

// PATCH /api/test-drives/:id/status (Admin only)
router.patch('/:id/status', protect, requireAdmin, async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Invalid status. Must be one of: ${ALLOWED_STATUSES.join(', ')}`,
      });
    }

    const booking = await TestDrive.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );
    if (!booking) {
      return res.status(404).json({ message: 'Test drive booking not found.' });
    }
    res.json(booking);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/test-drives/:id (Admin only)
router.delete('/:id', protect, requireAdmin, async (req, res, next) => {
  try {
    const booking = await TestDrive.findByIdAndDelete(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Test drive booking not found.' });
    }
    res.json({ message: 'Test drive booking deleted.', id: booking._id });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
