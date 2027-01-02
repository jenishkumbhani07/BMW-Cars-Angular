export type UserRole = 'customer' | 'user' | 'admin';

export interface User {
  id: string;
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  status?: string;
}

export interface AuthResponse {
  message?: string;
  token: string;
  user: User;
}

export type CarCategory = 'Sedan' | 'SUV' | 'M Performance' | 'Electric' | 'Hybrid';

export const LOCAL_GLB_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'BMW 4 Series Gran Coupé / F32 (2015)', url: '/models/2015_bmw_4-series_435i_m-sport_coupe_f32.glb' },
  { label: 'BMW 7 Series Sedan (F01)', url: '/models/bmw_7-series_sedan_f01.glb' },
  { label: 'BMW i5 M60 (2023)', url: '/models/2023_bmw_i5_m60.glb' },
  { label: 'BMW iX (2024)', url: '/models/2024_bmw_ix.glb' },
  { label: 'BMW iX1 (U11)', url: '/models/bmw-ix1-u11.glb' },
  { label: 'BMW iX3', url: '/models/bmw-ix3.glb' },
  { label: 'BMW M2 Competition (2019)', url: '/models/2019_bmw_m2_competition.glb' },
  { label: 'BMW M3 Competition (G80)', url: '/models/bmw_m3_competition_g80.glb' },
  { label: 'BMW M3 (E46)', url: '/models/bmw_m3_e46.glb' },
  { label: 'BMW M8 Competition Coupe (2020)', url: '/models/2020_bmw_m8_competition_coupe.glb' },
  { label: 'BMW X1 xDrive18d (2020)', url: '/models/2020_bmw_x1_xdrive_18d.glb' },
  { label: 'BMW X3 M40i (G01)', url: '/models/2018_bmw_x3_g01_model_m.glb' },
  { label: 'BMW X7 xDrive40i (2019)', url: '/models/2019_bmw_x7_xdrive40i.glb' },
  { label: 'BMW XM (2023)', url: '/models/2023_bmw_xm.glb' },
];

export function resolveCarModel3dUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/uploads/')) return `http://localhost:5000${value}`;
  if (value.startsWith('uploads/')) return `http://localhost:5000/${value}`;
  if (value.startsWith('/assets/models/')) return `/models/${value.slice('/assets/models/'.length)}`;
  if (value.startsWith('assets/models/')) return `/models/${value.slice('assets/models/'.length)}`;
  if (value.startsWith('/models/') || value.startsWith('/assets/')) return value;
  if (value.startsWith('models/') || value.startsWith('assets/')) return `/${value}`;
  return `/models/${value}`;
}

export interface Car {
  _id: string;
  modelName: string;
  series: string;
  category: string;
  price: number;
  tokenAmount?: number;
  fuelType: string;
  transmission: string;
  engine?: string;
  power?: string;
  torque?: string;
  acceleration?: string;
  topSpeed?: string;
  seats?: number;
  warranty?: string;
  features?: string[];
  imageUrl: string;
  model3dUrl?: string;
  tagline?: string;
  description?: string;
  stock: number;
  stockStatus?: string;
  isFeatured?: boolean;
  spotlightOrder?: number;
  createdAt?: string;
}

export function sortSpotlightCars(cars: Car[]): Car[] {
  return [...cars].sort((a, b) => {
    const ao = a.spotlightOrder && a.spotlightOrder > 0 ? a.spotlightOrder : Number.MAX_SAFE_INTEGER;
    const bo = b.spotlightOrder && b.spotlightOrder > 0 ? b.spotlightOrder : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });
}

export type TestDriveStatus = 'Pending' | 'Scheduled' | 'Confirmed' | 'Completed' | 'Rejected' | 'Cancelled';

export interface TestDrive {
  _id: string;
  passId: string;
  driverName: string;
  driverEmail: string;
  driverPhone: string;
  carId?: string;
  carName: string;
  carSeries?: string;
  dealership: string;
  date: string;
  timeSlot: string;
  driveMode?: string;
  specialRequests?: string;
  status: TestDriveStatus | string;
  rejectedAt?: string | null;
  createdAt?: string;
}

export type BookingStatus =
  | 'Pending'
  | 'Token Paid'
  | 'Accepted'
  | 'Confirmed'
  | 'Delivered'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export interface Booking {
  _id: string;
  bookingId: string;
  carId?: string;
  carName: string;
  price: string;
  tokenAmount?: number;
  name: string;
  phone: string;
  email: string;
  dealership: string;
  paymentOption?: string;
  paintColor?: string;
  userId?: string;
  stockDeducted?: boolean;
  status: BookingStatus | string;
  rejectedAt?: string | null;
  createdAt?: string;
}

export interface Enquiry {
  _id: string;
  ticketId: string;
  fullName: string;
  email: string;
  phone?: string;
  inquiryType?: string;
  preferredContact?: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface DashboardCounts {
  totalCars: number;
  totalVariants: number;
  totalCategories: number;
  totalUsers: number;
  totalEnquiries: number;
  totalReviews: number;
  totalTestDrives: number;
  totalBookings: number;
  totalServices: number;
}

export interface DashboardStatsResponse {
  counts: DashboardCounts;
  recentCars: Car[];
  recentUsers: User[];
  recentEnquiries: Enquiry[];
  recentTestDrives: TestDrive[];
  recentBookings: Booking[];
  recentServices: ServiceBooking[];
}

export interface ServiceBooking {
  _id: string;
  ticketId: string;
  userId?: string;
  carModel: string;
  regNumber?: string;
  servicePackage: string;
  estimatedCost?: string;
  preferredDate: string;
  preferredTime: string;
  serviceCenter: string;
  customerName: string;
  email: string;
  phone: string;
  odometer?: string;
  notes?: string;
  status: string;
  rejectedAt?: string | null;
  createdAt?: string;
}

export interface Variant {
  _id: string;
  carId?: string;
  carModel: string;
  variantName: string;
  engine?: string;
  fuelType?: string;
  power?: string;
  transmission?: string;
  price: number;
  createdAt?: string;
}

export interface CategoryItem {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  series?: string;
  icon?: string;
  carCount?: number;
  createdAt?: string;
}

export interface ReviewItem {
  _id: string;
  userName: string;
  userEmail?: string;
  carModel: string;
  rating: number;
  reviewText: string;
  status: 'Pending' | 'Approved' | 'Hidden' | 'Rejected' | string;
  date?: string;
}

export interface SystemSettings {
  _id?: string;
  websiteName: string;
  contactEmail: string;
  contactNumber: string;
  roadsideAssistance: string;
  address: string;
  footerText: string;
  enableOnlineBookings: boolean;
  enableTestDriveBooking: boolean;
  enableTestDriveBookings?: boolean;
  workingHours: string;
  bookingTokenAmount: string;
  updatedAt?: string;
}

export const SERVICE_PACKAGES: { name: string; cost: string; description: string }[] = [
  {
    name: 'BMW Value Service & Oil Change',
    cost: '₹14,999',
    description: 'Genuine BMW TwinPower Turbo oil, filter replacement, and 28-point safety check.',
  },
  {
    name: 'Comprehensive Periodic Maintenance',
    cost: '₹29,500',
    description: 'Full fluid service, cabin microfilter, brake inspection, and ISTA software diagnostics.',
  },
  {
    name: 'Brake Pad & Rotor Performance Kit',
    cost: '₹42,000',
    description: 'Genuine BMW/M brake pads, wear sensors, fluid flush, and dynamic road test.',
  },
  {
    name: 'BMW EV High-Voltage Health Check',
    cost: '₹12,500',
    description: 'Battery cell balancing diagnostic, charging port inspection, and coolant check.',
  },
  {
    name: 'Luxury Interior Detailing & Ceramic Shield',
    cost: '₹35,000',
    description: 'Merino leather conditioning, paint correction, and hydrophobic ceramic coating.',
  },
];

export interface BmwPaintOption {
  name: string;
  code: string;
  hex: string;
  priceAdd: number;
  finish: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const BMW_PAINT_OPTIONS: BmwPaintOption[] = [
  {
    name: 'Alpine White',
    code: '300',
    hex: '#f1f3f6',
    priceAdd: 0,
    finish: 'Non-Metallic Solid',
    metalness: 0.18,
    roughness: 0.28,
    clearcoat: 0.9,
  },
  {
    name: 'Black Sapphire Metallic',
    code: '475',
    hex: '#11161d',
    priceAdd: 120000,
    finish: 'Metallic',
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 1.0,
  },
  {
    name: 'Marina Bay Blue',
    code: 'C1K',
    hex: '#10449e',
    priceAdd: 180000,
    finish: 'M Metallic',
    metalness: 0.82,
    roughness: 0.2,
    clearcoat: 1.0,
  },
  {
    name: 'Isle of Man Green',
    code: 'C4G',
    hex: '#0e5b46',
    priceAdd: 210000,
    finish: 'Individual Metallic',
    metalness: 0.82,
    roughness: 0.21,
    clearcoat: 1.0,
  },
  {
    name: 'Toronto Red Metallic',
    code: 'C3G',
    hex: '#b01c26',
    priceAdd: 180000,
    finish: 'M Metallic',
    metalness: 0.8,
    roughness: 0.2,
    clearcoat: 1.0,
  },
  {
    name: 'Brooklyn Grey Metallic',
    code: 'C4P',
    hex: '#7e8894',
    priceAdd: 150000,
    finish: 'M Metallic',
    metalness: 0.65,
    roughness: 0.26,
    clearcoat: 0.95,
  },
];

export interface BmwWheelOption {
  id: 'standard' | 'msport' | 'competition' | 'aero';
  name: string;
  priceAdd: number;
  color: string;
  secondaryColor: string;
  metalness: number;
  roughness: number;
}

export const BMW_WHEEL_OPTIONS: BmwWheelOption[] = [
  {
    id: 'standard',
    name: 'Standard 5-Spoke Silver',
    priceAdd: 0,
    color: '#cbd5e1',
    secondaryColor: '#64748b',
    metalness: 0.88,
    roughness: 0.24,
  },
  {
    id: 'msport',
    name: 'M-Sport Double Spoke Gloss Black',
    priceAdd: 150000,
    color: '#181c24',
    secondaryColor: '#3f4756',
    metalness: 0.82,
    roughness: 0.18,
  },
  {
    id: 'competition',
    name: 'Competition Forged Bronze',
    priceAdd: 240000,
    color: '#9b7a4f',
    secondaryColor: '#5c472d',
    metalness: 0.9,
    roughness: 0.22,
  },
  {
    id: 'aero',
    name: 'i-Series Aero Bi-Color',
    priceAdd: 180000,
    color: '#94a3b8',
    secondaryColor: '#0c1424',
    metalness: 0.85,
    roughness: 0.22,
  },
];

export interface BmwCaliperOption {
  name: string;
  hex: string;
}

export const BMW_CALIPER_OPTIONS: BmwCaliperOption[] = [
  { name: 'M Blue', hex: '#1d4ed8' },
  { name: 'Red', hex: '#dc2626' },
  { name: 'Gold', hex: '#d97706' },
  { name: 'Black', hex: '#18181b' },
];

export interface CityOnRoadRate {
  city: string;
  rtoPct: number;
  insurancePct: number;
  fastagOther: number;
}

export const CITY_ON_ROAD_RATES: CityOnRoadRate[] = [
  { city: 'Mumbai', rtoPct: 13.0, insurancePct: 3.8, fastagOther: 3500 },
  { city: 'Delhi NCR', rtoPct: 10.0, insurancePct: 3.5, fastagOther: 3500 },
  { city: 'Bengaluru', rtoPct: 18.0, insurancePct: 4.0, fastagOther: 3500 },
  { city: 'Hyderabad', rtoPct: 14.0, insurancePct: 3.8, fastagOther: 3500 },
  { city: 'Pune', rtoPct: 12.0, insurancePct: 3.7, fastagOther: 3500 },
  { city: 'Ahmedabad', rtoPct: 6.0, insurancePct: 3.4, fastagOther: 3500 },
  { city: 'Chennai', rtoPct: 15.0, insurancePct: 3.9, fastagOther: 3500 },
];

export const SHOWROOM_HUBS: string[] = [
  'Mumbai — Worli Sea Face',
  'Delhi — Gurugram CyberHub',
  'Bengaluru — Lavelle Road',
  'Hyderabad — Jubilee Hills',
  'Pune — Koregaon Park',
  'Chennai — Mount Road',
  'Ahmedabad — SG Highway',
  'Surat — Dumas Road',
];

export const TIME_SLOTS: string[] = [
  '10:00 AM',
  '11:30 AM',
  '02:00 PM',
  '04:00 PM',
  '05:30 PM',
];

export const DRIVE_MODES: string[] = [
  'Dynamic Highway & City',
  'Urban Comfort Loop',
  'Performance & Handling Route',
  'Electric Efficiency Tour',
];

export const PAYMENT_OPTIONS: string[] = [
  'Token Booking (₹2,00,000)',
  'Full Ex-Showroom Payment',
  'BMW Financial Services Loan',
];

export const INQUIRY_TYPES: string[] = [
  'New Vehicle Purchase',
  'Test Drive Assistance',
  'BMW Financial Services / EMI',
  'Corporate / Fleet Sales',
  'Service & Warranty',
];

export const CATEGORY_FILTERS: { label: string; value: string }[] = [
  { label: 'All', value: 'All' },
  { label: 'Sedan', value: 'Sedan' },
  { label: 'X-Series SUV', value: 'SUV' },
  { label: 'M Performance', value: 'M Performance' },
  { label: 'i-Series Electric', value: 'Electric' },
  { label: 'Hybrid', value: 'Hybrid' },
];

const LEGACY_IMAGE_ALIASES: Record<string, string> = {
  'bmw-3-series.jpg': '/images/bmw4sedan.jpg',
  'bmw4sedan.jpg': '/images/bmw4sedan.jpg',
  'bmw-5-series.jpg': '/images/bmw7sedan.jpg',
  'bmw-7-series.jpg': '/images/bmw7sedan.jpg',
  'bmw-x1.jpg': '/images/bmwx1sdrive18i.jpg',
  'bmw-x3.jpg': '/images/bmwx3xdrive.jpg',
  'bmw-x5.jpg': '/images/bmwx7sdrive40i.jpg',
  'bmw-x7.jpg': '/images/bmwx7sdrive40i.jpg',
  'bmw-m2.jpg': '/images/bmwm2.jpg',
  'bmw-m340i.jpg': '/images/bmwm3competition.jpg',
  'bmw-m4.jpg': '/images/bmwm3competition.jpg',
  'bmw-m8.jpg': '/images/bmwm8competitioncoupe.jpg',
  'bmw-i4.jpg': '/images/bmwi5m60.jpg',
  'bmwi5m60.jpg': '/images/bmwi5m60.jpg',
  'bmw-ix.jpg': '/images/bmwixxdrive40.jpg',
  'bmw-i7.jpg': '/images/bmwi5m60.jpg',
  'm2.jpg': '/images/bmwm2.jpg',
  'm3.jpg': '/images/bmwm3competition.jpg',
  'm4.jpg': '/images/bmwm3competition.jpg',
  'm8.jpg': '/images/bmwm8competitioncoupe.jpg',
  'x1.jpg': '/images/bmwx1sdrive18i.jpg',
  'x3.jpg': '/images/bmwx3xdrive.jpg',
  'x5.jpg': '/images/bmwx7sdrive40i.jpg',
  'x7.jpg': '/images/bmwx7sdrive40i.jpg',
};

function cleanRawPath(raw?: string): string {
  return (raw || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/\\/g, '/');
}

export function isLocalFilePath(raw?: string): boolean {
  const cleaned = cleanRawPath(raw);
  if (!cleaned) return false;
  return /^[a-zA-Z]:\//.test(cleaned) || /^file:\/\//i.test(cleaned);
}

export function resolveCarImage(imageUrl?: string): string {
  const trimmed = cleanRawPath(imageUrl);
  if (!trimmed || isLocalFilePath(trimmed)) {
    return '/images/hero-bmw.jpg';
  }
  if (trimmed.startsWith('/uploads/')) {
    return `http://localhost:5000${trimmed}`;
  }
  if (trimmed.startsWith('uploads/')) {
    return `http://localhost:5000/${trimmed}`;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }

  let normalized = trimmed;
  if (normalized.startsWith('public/images/')) {
    normalized = `/${normalized.slice('public/'.length)}`;
  } else if (normalized.startsWith('/public/images/')) {
    normalized = normalized.slice('/public'.length);
  } else if (normalized.startsWith('images/')) {
    normalized = `/${normalized}`;
  }

  const fileNameKey = normalized.split('/').pop()?.toLowerCase() || '';
  if (LEGACY_IMAGE_ALIASES[fileNameKey]) {
    return LEGACY_IMAGE_ALIASES[fileNameKey];
  }

  if (normalized.startsWith('/')) {
    return normalized;
  }
  return `/images/${normalized}`;
}

export function onCarImgError(event: Event): void {
  const img = event.target as HTMLImageElement | null;
  if (!img || img.dataset['fallbackApplied']) return;
  img.dataset['fallbackApplied'] = 'true';
  img.src = '/images/hero-bmw.jpg';
}

export function extractHorsepower(power?: string): number {
  if (!power) return 0;
  const match = String(power).match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

export function parseBookingPrice(priceStr: string | undefined, cars: Car[], carName?: string, carId?: string): number {
  // Prefer matched car's authoritative ex-showroom price when booking price is a token label
  const normalized = String(priceStr || '').trim();
  if (normalized && !/token/i.test(normalized)) {
    const digits = normalized.replace(/[^0-9]/g, '');
    const parsed = Number(digits);
    if (!Number.isNaN(parsed) && parsed >= 500000) {
      return parsed;
    }
  }
  const matched =
    (carId && cars.find((c) => c._id === carId)) ||
    (carName && cars.find((c) => c.modelName.toLowerCase() === carName.toLowerCase()));
  return matched ? matched.price : 0;
}

export const DEFAULT_TOKEN_AMOUNT = 100000;

export function getCarTokenAmount(car?: Partial<Car> | null): number {
  const raw = Number(car?.tokenAmount);
  return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_TOKEN_AMOUNT;
}

export function formatINR(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatINRPlain(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatCompactINR(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return formatINR(num);
}

export function getCategoryDisplay(category: string): string {
  if (category === 'SUV') return 'X-Series SUV';
  if (category === 'Electric') return 'i-Series Electric';
  return category || 'BMW';
}

export function getCategoryBadgeClass(category: string): string {
  switch (category) {
    case 'SUV':
      return 'badge-cat-suv';
    case 'M Performance':
      return 'badge-cat-m';
    case 'Electric':
      return 'badge-cat-electric';
    case 'Hybrid':
      return 'badge-cat-hybrid';
    default:
      return 'badge-cat-sedan';
  }
}

export function getStatusClass(status: string): string {
  const key = String(status || '').toLowerCase().trim();
  switch (key) {
    case 'pending':
    case 'scheduled':
    case 'hidden':
    case 'new':
    case 'limited stock':
      return 'status-pending';
    case 'token paid':
    case 'contacted':
    case 'in progress':
    case 'in service':
    case 'accepted':
    case 'confirmed':
      return 'status-confirmed';
    case 'delivered':
      return 'status-delivered';
    case 'approved':
    case 'completed':
    case 'closed':
    case 'available':
    case 'in stock':
      return 'status-completed';
    case 'rejected':
    case 'cancelled':
    case 'out of stock':
      return 'status-cancelled';
    default:
      return 'status-pending';
  }
}
