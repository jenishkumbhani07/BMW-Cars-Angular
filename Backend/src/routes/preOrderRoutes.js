const crypto = require('crypto');
const express = require('express');
const PreOrder = require('../models/PreOrder');
const Car = require('../models/Car');
const { protect, optionalAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const TOKEN_AMOUNT = 200000;

// Strict lifecycle transition rules enforced server-side
const ALLOWED_TRANSITIONS = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Delivered', 'Cancelled'],
  Delivered: ['Completed'],
  Completed: [],
  Cancelled: [],
};

const generateBookingRef = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const ref = `BMW-PO-${suffix}`;
    const exists = await PreOrder.exists({ bookingRef: ref });
    if (!exists) return ref;
  }
  return `BMW-PO-${Date.now().toString(36).toUpperCase().slice(-6)}`;
};

// POST /api/pre-orders (Public or Authenticated)
router.post('/', optionalAuth, async (req, res, next) => {
  try {
    const { userName, email, phone, carId, paintColor, hub } = req.body;

    if (!userName || !email || !phone || !carId || !paintColor || !hub) {
      return res.status(400).json({ message: 'All pre-order fields are required.' });
    }

    const car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({ message: 'Selected BMW model not found.' });
    }

    const bookingRef = await generateBookingRef();
    const preOrder = await PreOrder.create({
      bookingRef,
      userId: req.user ? req.user._id : null,
      userName: String(userName).trim(),
      email: String(email).toLowerCase().trim(),
      phone: String(phone).trim(),
      carId: car._id,
      carName: car.name,
      carPrice: car.price,
      paintColor: String(paintColor).trim(),
      hub: String(hub).trim(),
      tokenAmount: TOKEN_AMOUNT,
      status: 'Pending',
    });

    res.status(201).json(preOrder);
  } catch (error) {
    next(error);
  }
});

// GET /api/pre-orders/my (Authenticated User)
router.get('/my', protect, async (req, res, next) => {
  try {
    const orders = await PreOrder.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('carId', 'name series category image price');
    res.json(orders);
  } catch (error) {
    next(error);
  }
});

// GET /api/pre-orders/track/:bookingRef (Public status summary lookup without PII)
router.get('/track/:bookingRef', async (req, res, next) => {
  try {
    const ref = String(req.params.bookingRef).trim().toUpperCase();
    const order = await PreOrder.findOne({ bookingRef: ref }).select(
      'bookingRef carName carPrice paintColor hub tokenAmount status createdAt updatedAt'
    );
    if (!order) {
      return res.status(404).json({ message: `No pre-order found with reference ${ref}.` });
    }
    res.json(order);
  } catch (error) {
    next(error);
  }
});

// GET /api/pre-orders (Admin only)
router.get('/', protect, requireAdmin, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'All') {
      filter.status = req.query.status;
    }
    const orders = await PreOrder.find(filter)
      .sort({ createdAt: -1 })
      .populate('carId', 'name series category price image stock');
    res.json(orders);
  } catch (error) {
    next(error);
  }
});

// PATCH /api/pre-orders/:id/status (Admin only, strict state machine)
router.patch('/:id/status', protect, requireAdmin, async (req, res, next) => {
  try {
    const { status: nextStatus } = req.body;
    const order = await PreOrder.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Pre-order not found.' });
    }

    const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      const reason =
        allowedNext.length === 0
          ? `Order is already finalized as "${order.status}" and cannot be modified.`
          : `Invalid transition from "${order.status}" to "${nextStatus}". Allowed: ${allowedNext.join(', ')}.`;
      return res.status(400).json({ message: reason });
    }

    const previousStatus = order.status;
    order.status = nextStatus;
    await order.save();

    // Update vehicle stock allocation on confirmation / cancellation of a confirmed order
    if (previousStatus === 'Pending' && nextStatus === 'Confirmed') {
      await Car.updateOne({ _id: order.carId, stock: { $gt: 0 } }, { $inc: { stock: -1 } });
    } else if (previousStatus === 'Confirmed' && nextStatus === 'Cancelled') {
      await Car.updateOne({ _id: order.carId }, { $inc: { stock: 1 } });
    }

    res.json(order);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/pre-orders/:id (Admin only)
router.delete('/:id', protect, requireAdmin, async (req, res, next) => {
  try {
    const order = await PreOrder.findByIdAndDelete(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Pre-order not found.' });
    }
    res.json({ message: `Pre-order ${order.bookingRef} deleted.`, id: order._id });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
