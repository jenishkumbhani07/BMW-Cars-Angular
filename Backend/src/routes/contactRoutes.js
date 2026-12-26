const express = require('express');
const Contact = require('../models/Contact');
const { protect, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// POST /api/contacts (Public)
router.post('/', async (req, res, next) => {
  try {
    const { name, email, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ message: 'Name, email, and message are required.' });
    }

    const inquiry = await Contact.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      message: String(message).trim(),
    });

    res.status(201).json(inquiry);
  } catch (error) {
    next(error);
  }
});

// GET /api/contacts (Admin only)
router.get('/', protect, requireAdmin, async (_req, res, next) => {
  try {
    const inquiries = await Contact.find().sort({ createdAt: -1 });
    res.json(inquiries);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/contacts/:id (Admin only)
router.delete('/:id', protect, requireAdmin, async (req, res, next) => {
  try {
    const inquiry = await Contact.findByIdAndDelete(req.params.id);
    if (!inquiry) {
      return res.status(404).json({ message: 'Contact message not found.' });
    }
    res.json({ message: 'Inquiry deleted.', id: inquiry._id });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
