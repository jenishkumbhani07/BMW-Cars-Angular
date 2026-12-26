const express = require('express');
const Car = require('../models/Car');
const PreOrder = require('../models/PreOrder');
const TestDrive = require('../models/TestDrive');
const Contact = require('../models/Contact');
const User = require('../models/User');
const { protect, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/admin/stats (Admin only)
router.get('/stats', protect, requireAdmin, async (_req, res, next) => {
  try {
    const [preOrders, testDrives, cars, contactCount, userCount] = await Promise.all([
      PreOrder.find().sort({ createdAt: -1 }).populate('carId', 'price name series category'),
      TestDrive.find().sort({ createdAt: -1 }),
      Car.find(),
      Contact.countDocuments(),
      User.countDocuments({ role: 'user' }),
    ]);

    const financials = {
      totalRevenuePipeline: 0,
      confirmedValue: 0,
      pendingValue: 0,
      deliveredValue: 0,
      completedValue: 0,
      cancelledValue: 0,
      tokenDeposits: 0,
    };

    const preOrderCounts = {
      total: preOrders.length,
      pending: 0,
      confirmed: 0,
      delivered: 0,
      completed: 0,
      cancelled: 0,
    };

    for (const order of preOrders) {
      const value =
        typeof order.carPrice === 'number' && order.carPrice > 0
          ? order.carPrice
          : order.carId?.price || 0;
      const token = order.tokenAmount || 200000;

      if (order.status === 'Pending') {
        preOrderCounts.pending += 1;
        financials.pendingValue += value;
        financials.totalRevenuePipeline += value;
        financials.tokenDeposits += token;
      } else if (order.status === 'Confirmed') {
        preOrderCounts.confirmed += 1;
        financials.confirmedValue += value;
        financials.totalRevenuePipeline += value;
        financials.tokenDeposits += token;
      } else if (order.status === 'Delivered') {
        preOrderCounts.delivered += 1;
        financials.confirmedValue += value;
        financials.deliveredValue += value;
        financials.totalRevenuePipeline += value;
        financials.tokenDeposits += token;
      } else if (order.status === 'Completed') {
        preOrderCounts.completed += 1;
        financials.confirmedValue += value;
        financials.completedValue += value;
        financials.totalRevenuePipeline += value;
        financials.tokenDeposits += token;
      } else if (order.status === 'Cancelled') {
        preOrderCounts.cancelled += 1;
        financials.cancelledValue += value;
      }
    }

    const testDriveCounts = {
      total: testDrives.length,
      pending: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const td of testDrives) {
      const key = td.status.toLowerCase();
      if (testDriveCounts[key] !== undefined) {
        testDriveCounts[key] += 1;
      }
    }

    const categoryMap = new Map();
    let totalStock = 0;
    let lowStockCount = 0;
    for (const car of cars) {
      totalStock += car.stock;
      if (car.stock <= 2) lowStockCount += 1;
      categoryMap.set(car.category, (categoryMap.get(car.category) || 0) + 1);
    }

    const fleetCounts = {
      totalModels: cars.length,
      totalStock,
      lowStockCount,
      byCategory: Array.from(categoryMap.entries()).map(([category, count]) => ({
        category,
        count,
      })),
    };

    res.json({
      financials,
      preOrderCounts,
      testDriveCounts,
      fleetCounts,
      contactCount,
      userCount,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
