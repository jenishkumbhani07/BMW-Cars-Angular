const mongoose = require('mongoose');

const carSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Car name is required'],
      trim: true,
      unique: true,
    },
    series: {
      type: String,
      required: [true, 'Series is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: ['Sedan', 'SUV', 'M Performance', 'Electric'],
        message: 'Category must be Sedan, SUV, M Performance, or Electric',
      },
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [100000, 'Price must be at least 1,00,000'],
    },
    fuelType: {
      type: String,
      required: [true, 'Fuel type is required'],
      trim: true,
    },
    transmission: {
      type: String,
      required: [true, 'Transmission is required'],
      trim: true,
    },
    horsepower: {
      type: Number,
      required: [true, 'Horsepower is required'],
      min: [50, 'Horsepower must be at least 50'],
    },
    image: {
      type: String,
      required: [true, 'Image URL or path is required'],
      trim: true,
    },
    model3dUrl: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
    },
    stock: {
      type: Number,
      required: [true, 'Stock count is required'],
      min: [0, 'Stock cannot be negative'],
      default: 5,
    },
    featured: {
      type: Boolean,
      default: false,
    },
    spotlightOrder: {
      type: Number,
      default: 0,
      min: 0,
    },
    acceleration: {
      type: String,
      trim: true,
      default: '',
    },
    efficiency: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

carSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Car', carSchema);
