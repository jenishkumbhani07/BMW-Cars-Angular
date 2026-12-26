const mongoose = require('mongoose');

const PRE_ORDER_STATUSES = ['Pending', 'Confirmed', 'Delivered', 'Completed', 'Cancelled'];

const preOrderSchema = new mongoose.Schema(
  {
    bookingRef: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    userName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    carId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Car',
      required: [true, 'Car selection is required'],
    },
    carName: {
      type: String,
      required: [true, 'Car name is required'],
      trim: true,
    },
    carPrice: {
      type: Number,
      required: [true, 'Car price snapshot is required'],
      min: 0,
    },
    paintColor: {
      type: String,
      required: [true, 'Paint color is required'],
      trim: true,
    },
    hub: {
      type: String,
      required: [true, 'Delivery hub is required'],
      trim: true,
    },
    tokenAmount: {
      type: Number,
      default: 200000,
      immutable: true,
    },
    status: {
      type: String,
      enum: PRE_ORDER_STATUSES,
      default: 'Pending',
    },
  },
  { timestamps: true }
);

preOrderSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('PreOrder', preOrderSchema);
module.exports.PRE_ORDER_STATUSES = PRE_ORDER_STATUSES;
