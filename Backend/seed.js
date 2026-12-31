require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');
const Car = require('./src/models/Car');
const TestDrive = require('./src/models/TestDrive');
const PreOrder = require('./src/models/PreOrder');
const Contact = require('./src/models/Contact');

const BMW_MODELS = [
  {
    name: 'BMW 3 Series Gran Limousine',
    series: '3 Series',
    category: 'Sedan',
    price: 6060000,
    fuelType: 'Petrol',
    transmission: '8-Speed Steptronic',
    horsepower: 258,
    image: '/images/bmw4sedan.jpg',
    description:
      'Extended wheelbase executive sport sedan offering rear-seat lounge comfort, TwinPower Turbo agility, and BMW Curved Display.',
    stock: 9,
    featured: false,
    acceleration: '6.2 s',
    efficiency: '15.4 km/l',
  },
  {
    name: 'BMW 5 Series LWB',
    series: '5 Series',
    category: 'Sedan',
    price: 7290000,
    fuelType: 'Petrol',
    transmission: '8-Speed Automatic',
    horsepower: 255,
    image: '/images/bmw7sedan.jpg',
    description:
      'Next-generation long-wheelbase business athlete blending mild-hybrid precision, iconic illuminated kidney grille, and vegan Veganza upholstery.',
    stock: 7,
    featured: false,
    acceleration: '6.5 s',
    efficiency: '15.2 km/l',
  },
  {
    name: 'BMW 7 Series 740i',
    series: '7 Series',
    category: 'Sedan',
    price: 18420000,
    fuelType: 'Petrol',
    transmission: '8-Speed Steptronic',
    horsepower: 375,
    image: '/images/bmw7sedan.jpg',
    description:
      'The pinnacle of flagship luxury featuring the 31.3-inch 8K BMW Theatre Screen, Automatic Doors, Crystal Headlights, and air suspension.',
    stock: 4,
    featured: true,
    acceleration: '5.4 s',
    efficiency: '12.6 km/l',
  },
  {
    name: 'BMW X1 sDrive18i',
    series: 'X1',
    category: 'SUV',
    price: 4990000,
    fuelType: 'Petrol',
    transmission: '7-Speed Steptronic DCT',
    horsepower: 134,
    image: '/images/bmwx1sdrive18i.jpg',
    description:
      'Versatile compact Sports Activity Vehicle engineered for city confidence with panoramic glass roof, Parking Assistant, and intuitive iDrive 9.',
    stock: 12,
    featured: false,
    acceleration: '9.2 s',
    efficiency: '16.4 km/l',
  },
  {
    name: 'BMW X3 xDrive20d',
    series: 'X3',
    category: 'SUV',
    price: 7250000,
    fuelType: 'Diesel',
    transmission: '8-Speed Steptronic',
    horsepower: 190,
    image: '/images/bmwx3xdrive.jpg',
    description:
      'Dynamic midsize luxury SUV with intelligent xDrive all-wheel drive, adaptive suspension, and effortless long-distance grand touring efficiency.',
    stock: 8,
    featured: false,
    acceleration: '7.9 s',
    efficiency: '16.5 km/l',
  },
  {
    name: 'BMW X5 xDrive40i',
    series: 'X5',
    category: 'SUV',
    price: 9700000,
    fuelType: 'Petrol',
    transmission: '8-Speed Steptronic',
    horsepower: 375,
    image: '/images/bmwx7sdrive40i.jpg',
    description:
      'The original Sports Activity Vehicle elevated with 48V mild-hybrid inline-6 power, two-axle air suspension, and CraftedClarity glass controls.',
    stock: 6,
    featured: true,
    acceleration: '5.4 s',
    efficiency: '12.0 km/l',
  },
  {
    name: 'BMW X7 xDrive40i',
    series: 'X7',
    category: 'SUV',
    price: 13000000,
    fuelType: 'Petrol',
    transmission: '8-Speed Steptronic',
    horsepower: 375,
    image: '/images/bmwx7sdrive40i.jpg',
    description:
      'Commanding three-row flagship SUV with split-headlight architecture, Sky Lounge panoramic roof, captain seats, and Bowers & Wilkins audio.',
    stock: 5,
    featured: true,
    acceleration: '5.8 s',
    efficiency: '11.3 km/l',
  },
  {
    name: 'BMW M2 Coupe',
    series: 'M2',
    category: 'M Performance',
    price: 10300000,
    fuelType: 'Petrol',
    transmission: '8-Speed M Steptronic',
    horsepower: 473,
    image: '/images/bmwm2.jpg',
    description:
      'Pure rear-wheel-drive M essence distilled into a muscular compact coupe with a 3.0L TwinPower Turbo inline-six and Active M Differential.',
    stock: 3,
    featured: false,
    acceleration: '4.0 s',
    efficiency: '10.1 km/l',
  },
  {
    name: 'BMW M340i xDrive',
    series: 'M340i',
    category: 'M Performance',
    price: 7490000,
    fuelType: 'Petrol',
    transmission: '8-Speed M Steptronic',
    horsepower: 369,
    image: '/images/bmwm3competition.jpg',
    description:
      'Everyday performance icon tuned by BMW M with adaptive M suspension, M Sport exhaust, and blistering all-weather xDrive launches.',
    stock: 6,
    featured: false,
    acceleration: '4.4 s',
    efficiency: '13.0 km/l',
  },
  {
    name: 'BMW M4 Competition',
    series: 'M4',
    category: 'M Performance',
    price: 15300000,
    fuelType: 'Petrol',
    transmission: '8-Speed M Steptronic',
    horsepower: 523,
    image: '/images/bmwm3competition.jpg',
    description:
      'Track-honed coupe featuring M xDrive, carbon-fibre roof, forged M light-alloy wheels, and relentless high-revving twin-turbo performance.',
    stock: 3,
    featured: true,
    acceleration: '3.5 s',
    efficiency: '9.8 km/l',
  },
  {
    name: 'BMW M8 Competition Coupe',
    series: 'M8',
    category: 'M Performance',
    price: 24400000,
    fuelType: 'Petrol',
    transmission: '8-Speed M Steptronic',
    horsepower: 617,
    image: '/images/bmwm8competitioncoupe.jpg',
    description:
      'Flagship V8 grand tourer delivering supercar velocity with a 4.4L M TwinPower Turbo engine, carbon ceramic brakes, and bespoke Merino leather.',
    stock: 2,
    featured: true,
    acceleration: '3.2 s',
    efficiency: '8.7 km/l',
  },
  {
    name: 'BMW i4 eDrive35',
    series: 'i4',
    category: 'Electric',
    price: 7250000,
    fuelType: 'Electric',
    transmission: 'Single-Speed Automatic',
    horsepower: 281,
    image: '/images/bmwi5m60.jpg',
    description:
      'All-electric Gran Coupe uniting zero-emission serenity, low-center-of-gravity handling, DC fast charging, and up to 483 km WLTP range.',
    stock: 8,
    featured: false,
    acceleration: '6.0 s',
    efficiency: '483 km WLTP',
  },
  {
    name: 'BMW iX xDrive50',
    series: 'iX',
    category: 'Electric',
    price: 13950000,
    fuelType: 'Electric',
    transmission: 'Single-Speed Automatic',
    horsepower: 516,
    image: '/images/bmwixxdrive40.jpg',
    description:
      'Visionary electric flagship SAV built on a carbon-cage architecture with Shy Tech interior, dual-motor AWD, and up to 635 km range.',
    stock: 4,
    featured: true,
    acceleration: '4.6 s',
    efficiency: '635 km WLTP',
  },
  {
    name: 'BMW i7 xDrive60',
    series: 'i7',
    category: 'Electric',
    price: 20300000,
    fuelType: 'Electric',
    transmission: 'Single-Speed Automatic',
    horsepower: 536,
    image: '/images/bmwi5m60.jpg',
    description:
      'Whisper-quiet all-electric luxury flagship with dual eDrive motors, IconicSounds Electric by Hans Zimmer, and 625 km WLTP range.',
    stock: 3,
    featured: true,
    acceleration: '4.7 s',
    efficiency: '625 km WLTP',
  },
];

const seed = async () => {
  await connectDB();

  // 1. Seed default Admin account (admin@bmw.com / admin123)
  let admin = await User.findOne({ email: 'admin@bmw.com' }).select('+password');
  if (!admin) {
    admin = await User.create({
      name: 'BMW Showroom Admin',
      email: 'admin@bmw.com',
      password: 'admin123',
      role: 'admin',
      phone: '+91 98200 10001',
    });
    console.log('Created Admin account: admin@bmw.com / admin123');
  } else {
    console.log('Admin account already exists: admin@bmw.com');
  }

  // 2. Seed sample Customer account for tracker testing
  let demoUser = await User.findOne({ email: 'arjun.mehta@example.com' });
  if (!demoUser) {
    demoUser = await User.create({
      name: 'Arjun Mehta',
      email: 'arjun.mehta@example.com',
      password: 'user123',
      role: 'user',
      phone: '+91 98765 43210',
    });
    console.log('Created Demo Customer: arjun.mehta@example.com / user123');
  }

  // 3. Upsert 14 BMW Models
  const seededCars = {};
  for (const model of BMW_MODELS) {
    const car = await Car.findOneAndUpdate(
      { name: model.name },
      { $set: model },
      { upsert: true, new: true, runValidators: true }
    );
    seededCars[car.name] = car;
  }
  console.log(`Seeded/updated ${BMW_MODELS.length} BMW models.`);

  // 4. Seed sample Pre-Orders demonstrating all strict status lifecycle stages
  const samplePreOrders = [
    {
      bookingRef: 'BMW-PO-740A01',
      userId: demoUser._id,
      userName: demoUser.name,
      email: demoUser.email,
      phone: demoUser.phone,
      carName: 'BMW 7 Series 740i',
      paintColor: 'Black Sapphire Metallic',
      hub: 'Mumbai — Worli Sea Face',
      status: 'Pending',
    },
    {
      bookingRef: 'BMW-PO-M8C002',
      userId: demoUser._id,
      userName: demoUser.name,
      email: demoUser.email,
      phone: demoUser.phone,
      carName: 'BMW M8 Competition Coupe',
      paintColor: 'Frozen Portimao Blue',
      hub: 'Delhi — Gurugram CyberHub',
      status: 'Confirmed',
    },
    {
      bookingRef: 'BMW-PO-IX5003',
      userId: null,
      userName: 'Priya Nair',
      email: 'priya.nair@example.com',
      phone: '+91 98450 22311',
      carName: 'BMW iX xDrive50',
      paintColor: 'Mineral White Metallic',
      hub: 'Bengaluru — Lavelle Road',
      status: 'Delivered',
    },
    {
      bookingRef: 'BMW-PO-X7M004',
      userId: null,
      userName: 'Vikramaditya Rao',
      email: 'vikram.rao@example.com',
      phone: '+91 99001 88776',
      carName: 'BMW X7 xDrive40i',
      paintColor: 'Oxide Grey Metallic',
      hub: 'Hyderabad — Jubilee Hills',
      status: 'Completed',
    },
    {
      bookingRef: 'BMW-PO-M4C005',
      userId: null,
      userName: 'Kabir Malhotra',
      email: 'kabir.m@example.com',
      phone: '+91 98111 45452',
      carName: 'BMW M4 Competition',
      paintColor: 'Isle of Man Green',
      hub: 'Pune — Koregaon Park',
      status: 'Cancelled',
    },
  ];

  for (const order of samplePreOrders) {
    const car = seededCars[order.carName];
    if (!car) continue;
    await PreOrder.findOneAndUpdate(
      { bookingRef: order.bookingRef },
      {
        $setOnInsert: {
          ...order,
          carId: car._id,
          carPrice: car.price,
          tokenAmount: 200000,
        },
      },
      { upsert: true, new: true }
    );
  }
  console.log('Ensured sample pre-orders across all 5 lifecycle statuses.');

  // 5. Seed sample Test Drives if empty
  const existingTdCount = await TestDrive.countDocuments();
  if (existingTdCount === 0) {
    const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const twoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

    await TestDrive.insertMany([
      {
        userId: demoUser._id,
        userName: demoUser.name,
        email: demoUser.email,
        phone: demoUser.phone,
        carId: seededCars['BMW i7 xDrive60']._id,
        carName: 'BMW i7 xDrive60',
        preferredDate: nextWeek,
        hub: 'Mumbai — Worli Sea Face',
        status: 'Confirmed',
      },
      {
        userId: null,
        userName: 'Ananya Kulkarni',
        email: 'ananya.k@example.com',
        phone: '+91 97654 11223',
        carId: seededCars['BMW M4 Competition']._id,
        carName: 'BMW M4 Competition',
        preferredDate: twoDays,
        hub: 'Bengaluru — Lavelle Road',
        status: 'Pending',
      },
      {
        userId: null,
        userName: 'Siddharth Verma',
        email: 'siddharth.v@example.com',
        phone: '+91 98220 99881',
        carId: seededCars['BMW X5 xDrive40i']._id,
        carName: 'BMW X5 xDrive40i',
        preferredDate: yesterday,
        hub: 'Delhi — Gurugram CyberHub',
        status: 'Completed',
      },
    ]);
    console.log('Seeded 3 sample test drive bookings.');
  }

  // 6. Seed sample Contact inquiry if empty
  const existingContacts = await Contact.countDocuments();
  if (existingContacts === 0) {
    await Contact.create({
      name: 'Neha Deshmukh',
      email: 'neha.d@example.com',
      message:
        'Interested in corporate fleet lease terms for three BMW i4 eDrive35 units delivered to Pune.',
    });
    console.log('Seeded sample showroom inquiry.');
  }

  console.log('Seeding complete.');
  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
