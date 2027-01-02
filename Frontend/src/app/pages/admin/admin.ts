import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AiSentimentService, SentimentAnalysis, SentimentLabel } from '../../services/ai-sentiment.service';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ExportService } from '../../services/export.service';
import { Model3dCacheService } from '../../services/model-3d-cache.service';
import { ReceiptService } from '../../services/receipt.service';
import { SettingsService } from '../../services/settings.service';
import { AdminAnalytics } from './admin-analytics';
import { AdminDemandPredictor } from './admin-demand-predictor';
import {
  Booking,
  Car,
  CategoryItem,
  DashboardCounts,
  Enquiry,
  LOCAL_GLB_PRESETS,
  ReviewItem,
  ServiceBooking,
  SystemSettings,
  TestDrive,
  User,
  Variant,
  formatCompactINR,
  formatINR,
  getCarTokenAmount,
  getCategoryDisplay,
  getStatusClass,
  isLocalFilePath,
  onCarImgError,
  parseBookingPrice,
  resolveCarImage,
  resolveCarModel3dUrl,
  sortSpotlightCars,
} from '../../models/bmw.models';

export type AdminSection =
  | 'dashboard'
  | 'cars'
  | 'spotlight'
  | 'bookings'
  | 'services'
  | 'variants'
  | 'categories'
  | 'users'
  | 'images'
  | 'enquiries'
  | 'test-drives'
  | 'reviews'
  | 'profile'
  | 'settings';

interface NavItem {
  section: AdminSection;
  label: string;
  route: string;
  icon: string;
}

interface ShortcutItem {
  title: string;
  subtitle: string;
  section: AdminSection;
  route: string;
  icon: string;
}

interface CarFormModel {
  modelName: string;
  series: string;
  category: string;
  price: number;
  tokenAmount: number;
  fuelType: string;
  transmission: string;
  engine: string;
  power: string;
  torque: string;
  acceleration: string;
  topSpeed: string;
  seats: number;
  warranty: string;
  imageUrl: string;
  model3dUrl: string;
  tagline: string;
  description: string;
  stock: number;
  stockStatus: string;
  isFeatured: boolean;
  spotlightOrder: number;
  featuresText: string;
}

@Component({
  selector: 'app-admin',
  imports: [FormsModule, DatePipe, RouterLink, AdminAnalytics, AdminDemandPredictor],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class AdminDashboard implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly aiSentiment = inject(AiSentimentService);
  protected readonly auth = inject(AuthService);
  private readonly exportSvc = inject(ExportService);
  private readonly modelCache = inject(Model3dCacheService);
  private readonly receipt = inject(ReceiptService);
  private readonly settingsService = inject(SettingsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly nowMs = signal(Date.now());
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private demandPollTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly section = signal<AdminSection>('dashboard');
  protected readonly sidebarOpen = signal(false);
  protected readonly loading = signal(true);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly stockBusyId = signal<string | null>(null);
  protected readonly pdfBusyId = signal<string | null>(null);
  protected readonly pendingConfirm = signal<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'primary' | 'danger';
    onConfirm: () => void;
  } | null>(null);

  // Live collections
  protected readonly counts = signal<DashboardCounts | null>(null);
  protected readonly cars = signal<Car[]>([]);
  protected readonly bookings = signal<Booking[]>([]);
  protected readonly services = signal<ServiceBooking[]>([]);
  protected readonly variants = signal<Variant[]>([]);
  protected readonly categories = signal<CategoryItem[]>([]);
  protected readonly users = signal<User[]>([]);
  protected readonly enquiries = signal<Enquiry[]>([]);
  protected readonly testDrives = signal<TestDrive[]>([]);
  protected readonly reviews = signal<ReviewItem[]>([]);

  // Settings & Admin Profile
  protected settingsForm: SystemSettings = {
    websiteName: 'BMW Motors India',
    contactEmail: 'concierge@bmw-motors.com',
    contactNumber: '1800 102 2269',
    roadsideAssistance: '1800 419 2269',
    address: '',
    footerText: '',
    enableOnlineBookings: true,
    enableTestDriveBooking: true,
    workingHours: '',
    bookingTokenAmount: '₹2,00,000',
  };
  protected profileName = '';
  protected profilePhone = '';

  // Image editor map
  protected imageDrafts: Record<string, string> = {};

  // Car CRUD Modal
  protected readonly carModalOpen = signal(false);
  protected readonly editingCarId = signal<string | null>(null);
  protected readonly savingCar = signal(false);
  protected readonly savingSpotlight = signal(false);
  protected readonly selectedModelFile = signal<File | null>(null);
  protected readonly modelFileError = signal('');
  protected readonly selectedImageName = signal('');
  protected readonly imageUploadError = signal('');
  protected readonly uploadingCarImage = signal(false);
  protected readonly imagePreviewUrl = signal('');
  private localImageObjectUrl: string | null = null;
  protected readonly localGlbPresets = LOCAL_GLB_PRESETS;
  protected carForm: CarFormModel = this.emptyCarForm();
  protected readonly deleteCarTarget = signal<{ id: string; name: string } | null>(null);

  // Dedicated quick 3D Model modal per car
  protected readonly model3dCar = signal<Car | null>(null);
  protected model3dDraftUrl = '';
  protected readonly quickModelFile = signal<File | null>(null);
  protected readonly quickModelError = signal('');
  protected readonly savingModel3d = signal(false);
  protected readonly confirmRemove3d = signal(false);

  // Variant & Category add forms
  protected newVariant = {
    carModel: '',
    variantName: '',
    engine: '',
    fuelType: 'Petrol',
    power: '',
    transmission: '8-Speed Automatic',
    price: 7500000,
  };
  protected newCategory = { name: '', series: '', description: '', icon: '🚘' };

  // Filters
  protected readonly bookingFilter = signal('All');
  protected readonly testDriveFilter = signal('All');
  protected readonly serviceFilter = signal('All');
  protected readonly reviewSentimentFilter = signal<'All' | SentimentLabel>('All');
  protected readonly bookingStatusOptions = [
    'All',
    'Pending',
    'Token Paid',
    'Confirmed',
    'Delivered',
    'Completed',
    'Rejected',
    'Cancelled',
  ];
  protected readonly testDriveStatusOptions = [
    'All',
    'Pending',
    'Scheduled',
    'Confirmed',
    'Completed',
    'Rejected',
    'Cancelled',
  ];
  protected readonly serviceStatusOptions = [
    'All',
    'Pending',
    'Confirmed',
    'In Service',
    'Completed',
    'Rejected',
    'Cancelled',
  ];
  protected readonly carCategories = ['Sedan', 'SUV', 'M Performance', 'Electric', 'Hybrid'];
  protected readonly stockStatuses = ['Available', 'In Stock', 'Limited Stock', 'Out of Stock'];

  protected readonly navItems: NavItem[] = [
    { section: 'dashboard', label: 'Dashboard', route: '/admin', icon: '⊞' },
    { section: 'cars', label: 'Manage Cars', route: '/admin/cars', icon: '🚘' },
    { section: 'spotlight', label: 'Spotlight Models', route: '/admin/spotlight', icon: '✦' },
    { section: 'bookings', label: 'Manage Bookings', route: '/admin/bookings', icon: '📋' },
    { section: 'services', label: 'Manage Services', route: '/admin/services', icon: '🔧' },
    { section: 'variants', label: 'Manage Variants', route: '/admin/variants', icon: '⚙' },
    { section: 'categories', label: 'Manage Categories', route: '/admin/categories', icon: '▤' },
    { section: 'users', label: 'Manage Users', route: '/admin/users', icon: '👥' },
    { section: 'images', label: 'Manage Car Images', route: '/admin/images', icon: '🖼' },
    { section: 'enquiries', label: 'Manage Enquiries', route: '/admin/enquiries', icon: '✉' },
    { section: 'test-drives', label: 'Test Drives', route: '/admin/test-drives', icon: '🏎' },
    { section: 'reviews', label: 'Manage Reviews', route: '/admin/reviews', icon: '★' },
    { section: 'profile', label: 'Admin Profile', route: '/admin/profile', icon: '◉' },
    { section: 'settings', label: 'Settings', route: '/admin/settings', icon: '⚡' },
  ];

  protected readonly shortcuts: ShortcutItem[] = [
    { title: 'Showroom Fleet', subtitle: 'Add, edit or price cars', section: 'cars', route: '/admin/cars', icon: '🚘' },
    { title: 'Flagship Spotlight', subtitle: 'Order homepage hero cars', section: 'spotlight', route: '/admin/spotlight', icon: '✦' },
    { title: 'Booking Orders', subtitle: 'Lifecycle status control', section: 'bookings', route: '/admin/bookings', icon: '📋' },
    { title: 'Workshop Services', subtitle: 'Manage care tickets', section: 'services', route: '/admin/services', icon: '🔧' },
    { title: 'Powertrain Trims', subtitle: 'Engine & price variants', section: 'variants', route: '/admin/variants', icon: '⚙' },
    { title: 'Fleet Categories', subtitle: 'Series & segments', section: 'categories', route: '/admin/categories', icon: '▤' },
    { title: 'Customer Accounts', subtitle: 'Directory & access', section: 'users', route: '/admin/users', icon: '👥' },
    { title: 'Concierge Enquiries', subtitle: 'Respond to leads', section: 'enquiries', route: '/admin/enquiries', icon: '✉' },
    { title: 'VIP Test Drives', subtitle: 'Confirm driving passes', section: 'test-drives', route: '/admin/test-drives', icon: '🏎' },
    { title: 'Customer Reviews', subtitle: 'Moderate ratings', section: 'reviews', route: '/admin/reviews', icon: '★' },
    { title: 'Digital Assets', subtitle: 'Car image URLs', section: 'images', route: '/admin/images', icon: '🖼' },
    { title: 'System Settings', subtitle: 'Portal configuration', section: 'settings', route: '/admin/settings', icon: '⚡' },
  ];

  // Computed KPI metrics & slices
  protected readonly totalStockUnits = computed(() =>
    this.cars().reduce((sum, car) => sum + Math.max(0, Number(car.stock) || 0), 0)
  );

  protected readonly lowStockCars = computed(() =>
    this.cars().filter((c) => c.stock === 1 && c.stockStatus !== 'Out of Stock')
  );
  protected readonly outOfStockCars = computed(() =>
    this.cars().filter((c) => c.stock <= 0 || c.stockStatus === 'Out of Stock')
  );

  protected readonly kpiCards = computed<
    Array<{
      label: string;
      value: string | number;
      sub?: string;
      section: AdminSection;
      accent: string;
    }>
  >(() => {
    const c = this.counts();
    const totalCars = this.cars().length;
    const low = this.lowStockCars().length;
    const out = this.outOfStockCars().length;
    const stockSub =
      low > 0 || out > 0
        ? `Across ${totalCars} Models · Low: ${low} · Out: ${out}`
        : `Across ${totalCars} Models`;
    return [
      { label: 'Total Cars', value: c?.totalCars ?? totalCars, section: 'cars', accent: 'cyan' },
      {
        label: 'Total Units in Stock',
        value: `${this.totalStockUnits()} Units`,
        sub: stockSub,
        section: 'cars',
        accent: 'sky',
      },
      { label: 'Booking Orders', value: c?.totalBookings ?? this.bookings().length, section: 'bookings', accent: 'blue' },
      { label: 'Service Bookings', value: c?.totalServices ?? this.services().length, section: 'services', accent: 'emerald' },
      { label: 'Trim Variants', value: c?.totalVariants ?? this.variants().length, section: 'variants', accent: 'violet' },
      { label: 'Categories', value: c?.totalCategories ?? this.categories().length, section: 'categories', accent: 'indigo' },
      { label: 'Customers', value: c?.totalUsers ?? this.users().length, section: 'users', accent: 'sky' },
      { label: 'Concierge Leads', value: c?.totalEnquiries ?? this.enquiries().length, section: 'enquiries', accent: 'amber' },
      { label: 'Test Drives', value: c?.totalTestDrives ?? this.testDrives().length, section: 'test-drives', accent: 'rose' },
    ];
  });

  protected readonly recentCars = computed(() => this.cars().slice(0, 5));
  protected readonly spotlightCars = computed(() =>
    sortSpotlightCars(this.cars().filter((c) => Boolean(c.isFeatured)))
  );
  protected readonly availableForSpotlight = computed(() =>
    this.cars().filter((c) => !c.isFeatured)
  );
  protected readonly recentUsers = computed(() => this.users().slice(0, 5));
  protected readonly recentEnquiries = computed(() => this.enquiries().slice(0, 4));
  protected readonly upcomingTestDrives = computed(() => this.testDrives().slice(0, 6));

  protected readonly filteredBookings = computed(() => {
    const f = this.bookingFilter();
    return f === 'All' ? this.bookings() : this.bookings().filter((b) => b.status === f);
  });

  protected readonly filteredTestDrives = computed(() => {
    const f = this.testDriveFilter();
    return f === 'All' ? this.testDrives() : this.testDrives().filter((t) => t.status === f);
  });

  protected readonly filteredServices = computed(() => {
    const f = this.serviceFilter();
    return f === 'All' ? this.services() : this.services().filter((s) => s.status === f);
  });

  protected readonly reviewSentimentCounts = computed(() => this.aiSentiment.summarize(this.reviews()));

  protected readonly filteredReviews = computed(() => {
    const f = this.reviewSentimentFilter();
    const list = this.reviews();
    if (f === 'All') return list;
    return list.filter((r) => this.aiSentiment.analyzeReview(r).label === f);
  });

  protected getReviewSentiment(r: ReviewItem): SentimentAnalysis {
    return this.aiSentiment.analyzeReview(r);
  }

  protected readonly financials = computed(() => {
    const cars = this.cars();
    let totalPipeline = 0;
    let confirmedValue = 0;
    let pendingValue = 0;
    let tokenDeposits = 0;

    for (const b of this.bookings()) {
      if (b.status === 'Cancelled' || b.status === 'Rejected') continue;
      const val = parseBookingPrice(b.price, cars, b.carName, b.carId);
      totalPipeline += val;
      const matchedCar =
        (b.carId && cars.find((c) => c._id === b.carId)) ||
        cars.find((c) => c.modelName.toLowerCase() === b.carName.toLowerCase());
      const tok =
        b.tokenAmount !== undefined && Number.isFinite(Number(b.tokenAmount))
          ? Number(b.tokenAmount)
          : getCarTokenAmount(matchedCar);
      tokenDeposits += tok;
      if (b.status === 'Pending' || b.status === 'Token Paid') pendingValue += val;
      else confirmedValue += val;
    }
    return { totalPipeline, confirmedValue, pendingValue, tokenDeposits };
  });

  protected readonly formatINR = formatINR;
  protected readonly formatCompactINR = formatCompactINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getStatusClass = getStatusClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly isLocalFilePath = isLocalFilePath;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    const u = this.auth.currentUser();
    if (u) {
      this.profileName = u.name;
      this.profilePhone = u.phone || '';
    }
    this.route.data.subscribe((d) => {
      this.section.set((d['section'] as AdminSection) || 'dashboard');
      this.sidebarOpen.set(false);
    });
    this.countdownTimer = setInterval(() => this.nowMs.set(Date.now()), 60000);
    this.demandPollTimer = setInterval(() => this.silentRefreshDemandData(), 25000);
    this.loadAll();
  }

  ngOnDestroy(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.demandPollTimer) {
      clearInterval(this.demandPollTimer);
      this.demandPollTimer = null;
    }
  }

  private silentRefreshDemandData(): void {
    if (
      this.section() !== 'dashboard' ||
      this.loading() ||
      this.stockBusyId() ||
      this.busyId() ||
      this.carModalOpen() ||
      this.pendingConfirm()
    ) {
      return;
    }
    forkJoin({
      cars: this.api.getCars(),
      bookings: this.api.getBookings(),
      testDrives: this.api.getTestDrives(),
      stats: this.api.getDashboardStats(),
    }).subscribe({
      next: ({ cars, bookings, testDrives, stats }) => {
        if (this.stockBusyId() || this.busyId() || this.carModalOpen()) return;
        this.cars.set(cars);
        this.bookings.set(bookings);
        this.testDrives.set(testDrives);
        this.counts.set(stats.counts);
      },
      error: () => {
        // Silent background refresh — keep existing dashboard state on transient errors.
      },
    });
  }

  protected isRejectedOrCancelled(status: string): boolean {
    return status === 'Rejected' || status === 'Cancelled';
  }

  protected getAutoDeleteLabel(status: string, rejectedAt?: string | null): string {
    if (!this.isRejectedOrCancelled(status)) return '';
    if (!rejectedAt) return 'Auto-delete timer not set';
    const expiresAt = new Date(rejectedAt).getTime() + 24 * 60 * 60 * 1000;
    const remainingMs = expiresAt - this.nowMs();
    if (!Number.isFinite(remainingMs)) return 'Auto-delete timer not set';
    if (remainingMs <= 0) return 'Auto-deleting soon…';
    const totalMins = Math.floor(remainingMs / 60000);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `Auto-deletes in ${hours}h ${mins}m`;
  }

  protected loadAll(): void {
    this.loading.set(true);
    forkJoin({
      stats: this.api.getDashboardStats(),
      cars: this.api.getCars(),
      bookings: this.api.getBookings(),
      services: this.api.getServices(),
      variants: this.api.getVariants(),
      categories: this.api.getCategories(),
      users: this.api.getUsers(),
      enquiries: this.api.getEnquiries(),
      testDrives: this.api.getTestDrives(),
      reviews: this.api.getReviews(),
      settings: this.api.getSettings(),
    }).subscribe({
      next: (res) => {
        this.counts.set(res.stats.counts);
        this.cars.set(res.cars);
        this.imageDrafts = {};
        for (const car of res.cars) this.imageDrafts[car._id] = car.imageUrl || '';
        this.bookings.set(res.bookings);
        this.services.set(res.services);
        this.variants.set(res.variants);
        this.categories.set(res.categories);
        this.users.set(res.users);
        this.enquiries.set(res.enquiries);
        this.testDrives.set(res.testDrives);
        this.reviews.set(res.reviews);
        this.settingsForm = { ...this.settingsForm, ...res.settings };
        this.settingsService.applySettings(res.settings);
        this.loading.set(false);
      },
      error: (err) => {
        this.showFeedback('error', err?.error?.message || 'Failed to sync with port 5000 backend.');
        this.loading.set(false);
      },
    });
  }

  private refreshCounts(): void {
    this.api.getDashboardStats().subscribe({ next: (s) => this.counts.set(s.counts) });
  }

  protected logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  protected askConfirm(
    title: string,
    message: string,
    confirmLabel: string,
    tone: 'primary' | 'danger',
    onConfirm: () => void
  ): void {
    this.pendingConfirm.set({ title, message, confirmLabel, tone, onConfirm });
  }

  protected runPendingConfirm(): void {
    const current = this.pendingConfirm();
    this.pendingConfirm.set(null);
    current?.onConfirm();
  }

  protected cancelPendingConfirm(): void {
    this.pendingConfirm.set(null);
  }

  // Strict Forward-Only Lifecycle Helpers
  protected getActionMode(status: string): 'pending' | 'confirmed' | 'delivered' | 'completed' | 'rejected' {
    if (status === 'Pending' || status === 'Token Paid') return 'pending';
    if (status === 'Confirmed' || status === 'Accepted') return 'confirmed';
    if (status === 'Delivered') return 'delivered';
    if (status === 'Completed') return 'completed';
    return 'rejected';
  }

  protected getTestDriveMode(status: string): 'pending' | 'confirmed' | 'completed' | 'rejected' {
    if (status === 'Pending' || status === 'Scheduled') return 'pending';
    if (status === 'Confirmed') return 'confirmed';
    if (status === 'Completed') return 'completed';
    return 'rejected';
  }

  protected getServiceMode(status: string): 'pending' | 'confirmed' | 'completed' | 'rejected' {
    if (status === 'Pending') return 'pending';
    if (status === 'Confirmed' || status === 'In Service') return 'confirmed';
    if (status === 'Completed') return 'completed';
    return 'rejected';
  }

  protected requestBookingStatus(order: Booking, nextStatus: string): void {
    if (nextStatus === 'Confirmed') {
      this.askConfirm(
        'Confirm Pre-Order',
        `Confirm booking ${order.bookingId} for ${order.name} (${order.carName})? Once confirmed, Pending actions are locked.`,
        'Confirm Order',
        'primary',
        () => this.updateBookingStatus(order, 'Confirmed')
      );
      return;
    }
    if (nextStatus === 'Rejected' || nextStatus === 'Cancelled') {
      this.askConfirm(
        'Reject Pre-Order',
        `Reject booking ${order.bookingId} for ${order.name}? Any reserved stock will be restored and status buttons will lock.`,
        'Reject Order',
        'danger',
        () => this.updateBookingStatus(order, 'Rejected')
      );
      return;
    }
    this.updateBookingStatus(order, nextStatus);
  }

  protected updateBookingStatus(order: Booking, nextStatus: string): void {
    if (this.busyId() === order._id) return;
    this.busyId.set(order._id);
    this.api.updateBookingStatus(order._id, nextStatus).subscribe({
      next: (updated) => {
        const nextRejectedAt =
          updated.rejectedAt ??
          (this.isRejectedOrCancelled(updated.status) ? new Date().toISOString() : null);
        this.bookings.update((l) =>
          l.map((i) => (i._id === order._id ? { ...i, status: updated.status, rejectedAt: nextRejectedAt } : i))
        );
        this.busyId.set(null);
        this.refreshCounts();
        if (nextStatus === 'Rejected' || nextStatus === 'Cancelled') {
          this.api.getCars().subscribe({ next: (cars) => this.cars.set(cars) });
        }
        this.showFeedback('success', `${order.bookingId} updated to ${updated.status}.`);
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Unable to update booking status.');
      },
    });
  }

  protected requestDeleteBooking(order: Booking): void {
    this.askConfirm(
      'Delete Rejected Request',
      'Permanently delete this rejected request?',
      'Delete Now',
      'danger',
      () => this.executeDeleteBooking(order)
    );
  }

  private executeDeleteBooking(order: Booking): void {
    if (this.busyId() === order._id) return;
    this.busyId.set(order._id);
    this.api.deleteBooking(order._id).subscribe({
      next: () => {
        this.bookings.update((l) => l.filter((b) => b._id !== order._id));
        this.busyId.set(null);
        this.refreshCounts();
        this.api.getCars().subscribe({ next: (cars) => this.cars.set(cars) });
        this.showFeedback('success', 'Rejected request deleted');
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Unable to delete booking.');
      },
    });
  }

  protected getBookingValue(order: Booking): number {
    return parseBookingPrice(order.price, this.cars(), order.carName, order.carId);
  }

  // Car CRUD
  private emptyCarForm(): CarFormModel {
    return {
      modelName: '',
      series: '',
      category: 'Sedan',
      price: 7500000,
      tokenAmount: 100000,
      fuelType: 'Petrol',
      transmission: '8-Speed Steptronic',
      engine: '',
      power: '',
      torque: '',
      acceleration: '',
      topSpeed: '',
      seats: 5,
      warranty: '3 Years / Unlimited km',
      imageUrl: 'bmw7sedan.jpg',
      model3dUrl: '',
      tagline: '',
      description: '',
      stock: 5,
      stockStatus: 'Available',
      isFeatured: false,
      spotlightOrder: 0,
      featuresText: '',
    };
  }

  protected openAddCar(): void {
    this.editingCarId.set(null);
    this.selectedModelFile.set(null);
    this.modelFileError.set('');
    this.resetCarImageUploadState();
    this.carForm = this.emptyCarForm();
    this.carModalOpen.set(true);
  }

  protected openEditCar(car: Car): void {
    this.editingCarId.set(car._id);
    this.selectedModelFile.set(null);
    this.modelFileError.set('');
    this.resetCarImageUploadState();
    this.carForm = {
      modelName: car.modelName,
      series: car.series,
      category: car.category,
      price: car.price,
      tokenAmount: getCarTokenAmount(car),
      fuelType: car.fuelType,
      transmission: car.transmission,
      engine: car.engine || '',
      power: car.power || '',
      torque: car.torque || '',
      acceleration: car.acceleration || '',
      topSpeed: car.topSpeed || '',
      seats: car.seats || 5,
      warranty: car.warranty || '3 Years / Unlimited km',
      imageUrl: car.imageUrl || '',
      model3dUrl: car.model3dUrl || '',
      tagline: car.tagline || '',
      description: car.description || '',
      stock: car.stock,
      stockStatus: car.stockStatus || 'Available',
      isFeatured: Boolean(car.isFeatured),
      spotlightOrder: Number(car.spotlightOrder) || 0,
      featuresText: (car.features || []).join(', '),
    };
    this.carModalOpen.set(true);
  }

  protected resetCarImageUploadState(input?: HTMLInputElement): void {
    if (this.localImageObjectUrl) {
      URL.revokeObjectURL(this.localImageObjectUrl);
      this.localImageObjectUrl = null;
    }
    this.selectedImageName.set('');
    this.imageUploadError.set('');
    this.imagePreviewUrl.set('');
    this.uploadingCarImage.set(false);
    if (input) input.value = '';
  }

  protected onCarImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.imageUploadError.set('');
    if (!file) {
      this.resetCarImageUploadState(input);
      return;
    }
    const lower = file.name.toLowerCase();
    const validExt = ['.jpg', '.jpeg', '.png', '.webp', '.avif'].some((ext) => lower.endsWith(ext));
    if (!validExt) {
      this.imageUploadError.set('Only JPG, JPEG, PNG, WEBP, and AVIF image files are allowed.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.imageUploadError.set(
        `Image is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 10 MB allowed).`
      );
      input.value = '';
      return;
    }

    if (this.localImageObjectUrl) {
      URL.revokeObjectURL(this.localImageObjectUrl);
    }
    this.localImageObjectUrl = URL.createObjectURL(file);
    this.imagePreviewUrl.set(this.localImageObjectUrl);
    this.selectedImageName.set(file.name);
    this.uploadingCarImage.set(true);

    this.api.uploadCarImage(file).subscribe({
      next: (res) => {
        this.carForm.imageUrl = res.imageUrl;
        this.uploadingCarImage.set(false);
        this.showFeedback('success', `Image uploaded: ${res.filename}`);
      },
      error: (err) => {
        this.uploadingCarImage.set(false);
        this.imageUploadError.set(err?.error?.message || 'Image upload failed. Please try again.');
      },
    });
  }

  protected getCarFormPreviewSrc(): string {
    if (this.imagePreviewUrl()) return this.imagePreviewUrl();
    const raw = this.carForm.imageUrl.trim();
    if (!raw || isLocalFilePath(raw)) return '';
    return resolveCarImage(raw);
  }

  protected onModelFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.modelFileError.set('');
    if (!file) {
      this.selectedModelFile.set(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      this.modelFileError.set('Only .glb and .gltf files are allowed.');
      this.selectedModelFile.set(null);
      input.value = '';
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      this.modelFileError.set(
        `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB (exceeds 500 MB upload limit). Place it in Frontend/public/models/ and link it by URL instead.`
      );
      this.selectedModelFile.set(null);
      input.value = '';
      return;
    }
    this.selectedModelFile.set(file);
  }

  protected clearSelectedModelFile(input?: HTMLInputElement): void {
    this.selectedModelFile.set(null);
    this.modelFileError.set('');
    if (input) input.value = '';
  }

  protected formatFileSizeMb(bytes: number): string {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  protected saveCar(): void {
    if (!this.carForm.modelName.trim() || !this.carForm.series.trim()) {
      this.showFeedback('error', 'Model name and series are required.');
      return;
    }
    if (!Number.isFinite(Number(this.carForm.price)) || Number(this.carForm.price) <= 0) {
      this.showFeedback('error', 'Price must be a valid positive number.');
      return;
    }
    if (!Number.isFinite(Number(this.carForm.tokenAmount)) || Number(this.carForm.tokenAmount) < 0) {
      this.showFeedback('error', 'Booking token amount cannot be negative.');
      return;
    }
    if (!Number.isFinite(Number(this.carForm.stock)) || Number(this.carForm.stock) < 0) {
      this.showFeedback('error', 'Stock count cannot be negative.');
      return;
    }
    if (this.uploadingCarImage()) {
      this.showFeedback('error', 'Please wait for the car image upload to finish before saving.');
      return;
    }
    const cleanedImageUrl = this.carForm.imageUrl.trim().replace(/^["']+|["']+$/g, '').trim();
    if (isLocalFilePath(cleanedImageUrl)) {
      this.imageUploadError.set(
        'Local computer paths cannot be saved as image URLs. Please click "Choose File" to upload the image.'
      );
      this.showFeedback('error', 'Please upload the image using "Choose File" instead of pasting a local file path.');
      return;
    }
    const payload: Partial<Car> = {
      modelName: this.carForm.modelName.trim(),
      series: this.carForm.series.trim(),
      category: this.carForm.category,
      price: Number(this.carForm.price),
      tokenAmount: Number(this.carForm.tokenAmount),
      fuelType: this.carForm.fuelType.trim(),
      transmission: this.carForm.transmission.trim(),
      engine: this.carForm.engine.trim(),
      power: this.carForm.power.trim(),
      torque: this.carForm.torque.trim(),
      acceleration: this.carForm.acceleration.trim(),
      topSpeed: this.carForm.topSpeed.trim(),
      seats: Number(this.carForm.seats),
      warranty: this.carForm.warranty.trim(),
      imageUrl: cleanedImageUrl,
      model3dUrl: this.carForm.model3dUrl.trim(),
      tagline: this.carForm.tagline.trim(),
      description: this.carForm.description.trim(),
      stock: Number(this.carForm.stock),
      stockStatus: this.carForm.stockStatus,
      isFeatured: this.carForm.isFeatured,
      spotlightOrder: this.carForm.isFeatured ? Math.max(0, Number(this.carForm.spotlightOrder) || 0) : 0,
      features: this.carForm.featuresText.split(',').map((s) => s.trim()).filter(Boolean),
    };
    const modelFile = this.selectedModelFile();
    let requestBody: Partial<Car> | FormData = payload;
    if (modelFile) {
      const fd = new FormData();
      fd.append('modelName', payload.modelName || '');
      fd.append('series', payload.series || '');
      fd.append('category', payload.category || 'Sedan');
      fd.append('price', String(payload.price ?? 0));
      fd.append('tokenAmount', String(payload.tokenAmount ?? 100000));
      fd.append('fuelType', payload.fuelType || '');
      fd.append('transmission', payload.transmission || '');
      fd.append('engine', payload.engine || '');
      fd.append('power', payload.power || '');
      fd.append('torque', payload.torque || '');
      fd.append('acceleration', payload.acceleration || '');
      fd.append('topSpeed', payload.topSpeed || '');
      fd.append('seats', String(payload.seats ?? 5));
      fd.append('warranty', payload.warranty || '');
      fd.append('imageUrl', payload.imageUrl || '');
      fd.append('model3dUrl', payload.model3dUrl || '');
      fd.append('tagline', payload.tagline || '');
      fd.append('description', payload.description || '');
      fd.append('stock', String(payload.stock ?? 5));
      fd.append('stockStatus', payload.stockStatus || 'Available');
      fd.append('isFeatured', String(Boolean(payload.isFeatured)));
      fd.append('spotlightOrder', String(payload.spotlightOrder ?? 0));
      fd.append('features', JSON.stringify(payload.features || []));
      fd.append('model3d', modelFile, modelFile.name);
      requestBody = fd;
    }
    this.savingCar.set(true);
    const id = this.editingCarId();
    const obs$ = id ? this.api.updateCar(id, requestBody) : this.api.createCar(requestBody);
    obs$.subscribe({
      next: (saved) => {
        this.savingCar.set(false);
        this.selectedModelFile.set(null);
        this.modelFileError.set('');
        this.resetCarImageUploadState();
        this.carModalOpen.set(false);
        const resolved = resolveCarModel3dUrl(saved.model3dUrl);
        if (resolved) this.modelCache.evict(resolved);
        this.api.getCars().subscribe({
          next: (cars) => {
            this.cars.set(cars);
            this.imageDrafts[saved._id] = saved.imageUrl || '';
          },
        });
        this.refreshCounts();
        this.showFeedback('success', id ? `${saved.modelName} updated.` : `${saved.modelName} added.`);
      },
      error: (err) => {
        this.savingCar.set(false);
        this.showFeedback('error', err?.error?.message || 'Unable to save car.');
      },
    });
  }

  protected executeDeleteCar(): void {
    const t = this.deleteCarTarget();
    if (!t) return;
    this.api.deleteCar(t.id).subscribe({
      next: () => {
        this.deleteCarTarget.set(null);
        this.cars.update((l) => l.filter((c) => c._id !== t.id));
        this.refreshCounts();
        this.showFeedback('success', `${t.name} deleted from fleet.`);
      },
      error: (err) => {
        this.deleteCarTarget.set(null);
        this.showFeedback('error', err?.error?.message || 'Delete failed.');
      },
    });
  }

  // Services
  protected requestServiceStatus(srv: ServiceBooking, status: string): void {
    if (status === 'Confirmed') {
      this.askConfirm(
        'Confirm Service Booking',
        `Confirm workshop ticket ${srv.ticketId} for ${srv.customerName} (${srv.carModel})?`,
        'Confirm',
        'primary',
        () => this.updateServiceStatus(srv, 'Confirmed')
      );
      return;
    }
    if (status === 'Rejected' || status === 'Cancelled') {
      this.askConfirm(
        'Reject Service Booking',
        `Reject workshop ticket ${srv.ticketId} for ${srv.customerName}? Status buttons will lock.`,
        'Reject',
        'danger',
        () => this.updateServiceStatus(srv, 'Rejected')
      );
      return;
    }
    this.updateServiceStatus(srv, status);
  }

  protected updateServiceStatus(srv: ServiceBooking, status: string): void {
    if (this.busyId() === srv._id) return;
    this.busyId.set(srv._id);
    this.api.updateServiceStatus(srv._id, status).subscribe({
      next: (u) => {
        const nextRejectedAt =
          u.rejectedAt ??
          (this.isRejectedOrCancelled(u.status) ? new Date().toISOString() : null);
        this.services.update((l) =>
          l.map((i) => (i._id === srv._id ? { ...i, status: u.status, rejectedAt: nextRejectedAt } : i))
        );
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', `${srv.ticketId} updated to ${u.status}.`);
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Service update failed.');
      },
    });
  }

  protected requestDeleteService(srv: ServiceBooking): void {
    this.askConfirm(
      'Delete Rejected Request',
      'Permanently delete this rejected request?',
      'Delete Now',
      'danger',
      () => this.deleteService(srv)
    );
  }

  protected deleteService(srv: ServiceBooking): void {
    if (this.busyId() === srv._id) return;
    this.busyId.set(srv._id);
    this.api.deleteServiceBooking(srv._id).subscribe({
      next: () => {
        this.services.update((l) => l.filter((i) => i._id !== srv._id));
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', 'Rejected request deleted');
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Service delete failed.');
      },
    });
  }

  // Variants
  protected addVariant(): void {
    if (!this.newVariant.carModel.trim() || !this.newVariant.variantName.trim()) {
      this.showFeedback('error', 'Car model and variant name are required.');
      return;
    }
    if (!Number.isFinite(Number(this.newVariant.price)) || Number(this.newVariant.price) <= 0) {
      this.showFeedback('error', 'Variant price must be a positive number.');
      return;
    }
    this.api.createVariant(this.newVariant).subscribe({
      next: (v) => {
        this.variants.update((l) => [v, ...l]);
        this.newVariant.variantName = '';
        this.newVariant.engine = '';
        this.newVariant.power = '';
        this.refreshCounts();
        this.showFeedback('success', `Variant ${v.variantName} added.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to add variant.'),
    });
  }

  protected deleteVariant(v: Variant): void {
    this.api.deleteVariant(v._id).subscribe({
      next: () => {
        this.variants.update((l) => l.filter((i) => i._id !== v._id));
        this.refreshCounts();
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to delete variant.'),
    });
  }

  // Flagship Spotlight Management (unlimited models, persisted order)
  private persistSpotlightOrder(orderedIds: string[], successMsg: string): void {
    this.savingSpotlight.set(true);
    this.api.updateSpotlightOrder(orderedIds).subscribe({
      next: (res) => {
        this.cars.set(res.cars);
        this.savingSpotlight.set(false);
        this.showFeedback('success', successMsg);
      },
      error: (err) => {
        this.savingSpotlight.set(false);
        this.showFeedback('error', err?.error?.message || 'Failed to update Spotlight order.');
      },
    });
  }

  protected addToSpotlight(car: Car): void {
    const ids = [...this.spotlightCars().map((c) => c._id), car._id];
    this.persistSpotlightOrder(ids, `${car.modelName} added to Spotlight (#${ids.length}).`);
  }

  protected removeFromSpotlight(car: Car): void {
    const ids = this.spotlightCars().filter((c) => c._id !== car._id).map((c) => c._id);
    this.persistSpotlightOrder(ids, `${car.modelName} removed from Spotlight.`);
  }

  protected moveSpotlightCar(index: number, delta: -1 | 1): void {
    const ids = this.spotlightCars().map((c) => c._id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    this.persistSpotlightOrder(ids, `Spotlight order updated (moved to #${target + 1}).`);
  }

  protected setSpotlightPosition(carId: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawPos = Number(input.value);
    const ids = this.spotlightCars().map((c) => c._id);
    const currentIdx = ids.indexOf(carId);
    if (currentIdx === -1 || !Number.isFinite(rawPos)) return;
    const clampedTarget = Math.min(Math.max(Math.round(rawPos) - 1, 0), ids.length - 1);
    if (clampedTarget === currentIdx) {
      input.value = String(currentIdx + 1);
      return;
    }
    const [moved] = ids.splice(currentIdx, 1);
    ids.splice(clampedTarget, 0, moved);
    this.persistSpotlightOrder(ids, `Spotlight order updated (position #${clampedTarget + 1}).`);
  }

  // Categories
  protected addCategory(): void {
    if (!this.newCategory.name.trim()) {
      this.showFeedback('error', 'Category name is required.');
      return;
    }
    this.api.createCategory(this.newCategory).subscribe({
      next: (c) => {
        this.categories.update((l) => [...l, c]);
        this.newCategory = { name: '', series: '', description: '', icon: '🚘' };
        this.refreshCounts();
        this.showFeedback('success', `Category ${c.name} created.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to create category.'),
    });
  }

  protected deleteCategory(c: CategoryItem): void {
    this.api.deleteCategory(c._id).subscribe({
      next: () => {
        this.categories.update((l) => l.filter((i) => i._id !== c._id));
        this.refreshCounts();
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to delete category.'),
    });
  }

  // Users (never displays passwords)
  protected toggleUserStatus(user: User): void {
    const nextStatus = user.status === 'Suspended' ? 'Active' : 'Suspended';
    this.api.updateUser(user._id, { status: nextStatus }).subscribe({
      next: (u) => {
        this.users.update((l) => l.map((i) => (i._id === user._id ? { ...i, status: u.status } : i)));
        this.showFeedback('success', `${user.name} set to ${u.status}.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Unable to update user.'),
    });
  }

  protected deleteUser(user: User): void {
    if (user.role === 'admin') {
      this.showFeedback('error', 'Master admin account cannot be removed.');
      return;
    }
    this.api.deleteUser(user._id).subscribe({
      next: () => {
        this.users.update((l) => l.filter((i) => i._id !== user._id));
        this.refreshCounts();
        this.showFeedback('success', `User ${user.email} deleted.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to delete user.'),
    });
  }

  // Car Images
  protected saveCarImage(car: Car): void {
    const url = (this.imageDrafts[car._id] || '').trim().replace(/^["']+|["']+$/g, '').trim();
    if (!url) return;
    if (isLocalFilePath(url)) {
      this.showFeedback(
        'error',
        'Local computer paths cannot be saved. Use Edit Car → Choose File to upload the image.'
      );
      return;
    }
    this.api.updateCar(car._id, { imageUrl: url }).subscribe({
      next: (u) => {
        this.cars.update((l) => l.map((i) => (i._id === car._id ? { ...i, imageUrl: u.imageUrl } : i)));
        this.showFeedback('success', `Updated image for ${car.modelName}.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Image update failed.'),
    });
  }

  // Enquiries
  protected updateEnquiryStatus(msg: Enquiry, status: string): void {
    this.api.updateEnquiryStatus(msg._id, status).subscribe({
      next: (u) => {
        this.enquiries.update((l) => l.map((i) => (i._id === msg._id ? { ...i, status: u.status } : i)));
        this.showFeedback('success', `${msg.ticketId} marked ${status}.`);
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to update enquiry.'),
    });
  }

  protected deleteEnquiry(msg: Enquiry): void {
    this.api.deleteEnquiry(msg._id).subscribe({
      next: () => {
        this.enquiries.update((l) => l.filter((i) => i._id !== msg._id));
        this.refreshCounts();
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Failed to delete enquiry.'),
    });
  }

  // Test Drives
  protected requestTestDriveStatus(td: TestDrive, status: string): void {
    if (status === 'Confirmed') {
      this.askConfirm(
        'Confirm Test Drive',
        `Confirm test drive pass ${td.passId} for ${td.driverName} (${td.carName})?`,
        'Confirm',
        'primary',
        () => this.updateTestDriveStatus(td, 'Confirmed')
      );
      return;
    }
    if (status === 'Rejected' || status === 'Cancelled') {
      this.askConfirm(
        'Reject Test Drive',
        `Reject test drive pass ${td.passId} for ${td.driverName}? Status buttons will lock.`,
        'Reject',
        'danger',
        () => this.updateTestDriveStatus(td, 'Rejected')
      );
      return;
    }
    this.updateTestDriveStatus(td, status);
  }

  protected updateTestDriveStatus(td: TestDrive, status: string): void {
    if (this.busyId() === td._id) return;
    this.busyId.set(td._id);
    this.api.updateTestDriveStatus(td._id, status).subscribe({
      next: (u) => {
        const nextRejectedAt =
          u.rejectedAt ??
          (this.isRejectedOrCancelled(u.status) ? new Date().toISOString() : null);
        this.testDrives.update((l) =>
          l.map((i) => (i._id === td._id ? { ...i, status: u.status, rejectedAt: nextRejectedAt } : i))
        );
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', `${td.passId} updated to ${u.status}.`);
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Failed to update test drive.');
      },
    });
  }

  protected requestDeleteTestDrive(td: TestDrive): void {
    this.askConfirm(
      'Delete Rejected Request',
      'Permanently delete this rejected request?',
      'Delete Now',
      'danger',
      () => this.deleteTestDrive(td)
    );
  }

  protected deleteTestDrive(td: TestDrive): void {
    if (this.busyId() === td._id) return;
    this.busyId.set(td._id);
    this.api.deleteTestDrive(td._id).subscribe({
      next: () => {
        this.testDrives.update((l) => l.filter((i) => i._id !== td._id));
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', 'Rejected request deleted');
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Failed to delete test drive.');
      },
    });
  }

  // Reviews
  protected updateReviewStatus(r: ReviewItem, status: string): void {
    if (this.busyId() === r._id) return;
    this.busyId.set(r._id);
    this.api.updateReviewStatus(r._id, status).subscribe({
      next: (u) => {
        this.reviews.update((l) => l.map((i) => (i._id === r._id ? { ...i, status: u.status } : i)));
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', `Review by ${r.userName} marked ${u.status}.`);
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Failed to update review.');
      },
    });
  }

  protected requestDeleteReview(r: ReviewItem): void {
    this.askConfirm(
      'Delete Review',
      `Permanently delete review by ${r.userName} for ${r.carModel}?`,
      'Delete',
      'danger',
      () => this.deleteReview(r)
    );
  }

  protected deleteReview(r: ReviewItem): void {
    if (this.busyId() === r._id) return;
    this.busyId.set(r._id);
    this.api.deleteReview(r._id).subscribe({
      next: () => {
        this.reviews.update((l) => l.filter((i) => i._id !== r._id));
        this.busyId.set(null);
        this.refreshCounts();
        this.showFeedback('success', `Deleted review by ${r.userName}.`);
      },
      error: (err) => {
        this.busyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Failed to delete review.');
      },
    });
  }

  // Admin Profile & System Settings
  protected saveProfile(): void {
    if (!this.profileName.trim()) return;
    this.auth.updateProfile({ name: this.profileName.trim(), phone: this.profilePhone.trim() }).subscribe({
      next: () => this.showFeedback('success', 'Admin profile updated.'),
      error: (err) => this.showFeedback('error', err?.error?.message || 'Profile update failed.'),
    });
  }

  protected onToggleFeature(field: 'enableOnlineBookings' | 'enableTestDriveBooking'): void {
    const label = field === 'enableOnlineBookings' ? 'Online Bookings' : 'Test Drive Bookings';
    const nextVal = Boolean(this.settingsForm[field]);
    const payload: Partial<SystemSettings> =
      field === 'enableOnlineBookings'
        ? { enableOnlineBookings: nextVal }
        : { enableTestDriveBooking: nextVal, enableTestDriveBookings: nextVal };

    this.api.updateSettings(payload).subscribe({
      next: (s) => {
        this.settingsForm = { ...this.settingsForm, ...s };
        this.settingsService.applySettings(s);
        this.showFeedback(
          'success',
          `${label} ${nextVal ? 'ENABLED' : 'PAUSED'} — saved to MongoDB and synced live.`
        );
      },
      error: (err) => {
        // Revert optimistic checkbox toggle on failure
        this.settingsForm[field] = !nextVal;
        this.showFeedback('error', err?.error?.message || `Failed to update ${label}.`);
      },
    });
  }

  protected saveSettings(): void {
    const payload: Partial<SystemSettings> = {
      ...this.settingsForm,
      enableOnlineBookings: Boolean(this.settingsForm.enableOnlineBookings),
      enableTestDriveBooking: Boolean(this.settingsForm.enableTestDriveBooking),
      enableTestDriveBookings: Boolean(this.settingsForm.enableTestDriveBooking),
    };
    this.api.updateSettings(payload).subscribe({
      next: (s) => {
        this.settingsForm = { ...s };
        this.settingsService.applySettings(s);
        this.showFeedback('success', 'System settings saved to MongoDB and synced across showroom.');
      },
      error: (err) => this.showFeedback('error', err?.error?.message || 'Settings save failed.'),
    });
  }

  // One-Click CSV Exports (UTF-8 BOM Excel-friendly)
  protected exportBookingsCsv(): void {
    const rows = this.filteredBookings().map((b) => [
      b.bookingId,
      b.name,
      b.email,
      b.phone,
      b.carName,
      b.paintColor || '',
      b.dealership,
      b.paymentOption || `Token Booking (${formatINR(b.tokenAmount ?? 100000)})`,
      formatINR(this.getBookingValue(b)),
      b.status,
      b.createdAt ? new Date(b.createdAt).toISOString().split('T')[0] : '',
    ]);
    const file = this.exportSvc.exportToCsv(
      'bmw-bookings',
      ['Booking Ref', 'Customer Name', 'Email', 'Phone', 'Car Model', 'Build / Paint', 'Dealership', 'Payment Option', 'Amount (INR)', 'Status', 'Date'],
      rows
    );
    this.showFeedback('success', `Exported ${rows.length} booking(s) to ${file}.`);
  }

  protected exportTestDrivesCsv(): void {
    const rows = this.filteredTestDrives().map((td) => [
      td.passId,
      td.driverName,
      td.driverEmail,
      td.driverPhone,
      td.carName,
      td.dealership,
      td.date,
      td.timeSlot,
      td.driveMode || '',
      td.status,
    ]);
    const file = this.exportSvc.exportToCsv(
      'bmw-test-drives',
      ['Pass Code', 'Driver Name', 'Email', 'Phone', 'Car Model', 'Dealership', 'Preferred Date', 'Time Slot', 'Drive Mode', 'Status'],
      rows
    );
    this.showFeedback('success', `Exported ${rows.length} test drive(s) to ${file}.`);
  }

  protected exportEnquiriesCsv(): void {
    const rows = this.enquiries().map((e) => [
      e.ticketId,
      e.fullName,
      e.email,
      e.phone || '',
      e.inquiryType || '',
      e.preferredContact || '',
      e.message,
      e.status,
      e.createdAt ? new Date(e.createdAt).toISOString().split('T')[0] : '',
    ]);
    const file = this.exportSvc.exportToCsv(
      'bmw-enquiries',
      ['Ticket ID', 'Customer Name', 'Email', 'Phone', 'Enquiry Type', 'Preferred Contact', 'Message', 'Status', 'Date'],
      rows
    );
    this.showFeedback('success', `Exported ${rows.length} enquiry/enquiries to ${file}.`);
  }

  protected isOutOfStock(car: Car): boolean {
    return car.stock <= 0 || car.stockStatus === 'Out of Stock';
  }

  protected adjustCarStock(car: Car, delta: number): void {
    const current = Math.max(0, Number(car.stock) || 0);
    const nextStock = Math.max(0, current + delta);
    if (nextStock === current || this.stockBusyId() === car._id) return;

    const nextStatus =
      nextStock <= 0 ? 'Out of Stock' : nextStock <= 2 ? 'Limited Stock' : 'Available';

    this.stockBusyId.set(car._id);
    this.api.updateCar(car._id, { stock: nextStock, stockStatus: nextStatus }).subscribe({
      next: (updated) => {
        const finalStock = typeof updated.stock === 'number' ? updated.stock : nextStock;
        const finalStatus = updated.stockStatus || nextStatus;
        this.cars.update((list) =>
          list.map((c) => (c._id === car._id ? { ...c, stock: finalStock, stockStatus: finalStatus } : c))
        );
        this.stockBusyId.set(null);
        this.showFeedback('success', `Stock updated to ${finalStock} for ${car.modelName}.`);
      },
      error: (err) => {
        this.stockBusyId.set(null);
        this.showFeedback('error', err?.error?.message || 'Unable to update stock.');
      },
    });
  }

  protected async downloadBookingPdf(order: Booking): Promise<void> {
    this.pdfBusyId.set(order._id);
    try {
      const car =
        this.cars().find((c) => c._id === order.carId) ||
        this.cars().find((c) => c.modelName.toLowerCase() === order.carName.toLowerCase()) ||
        null;
      const file = await this.receipt.downloadBookingReceipt(order, car);
      this.showFeedback('success', `Downloaded ${file}.`);
    } finally {
      this.pdfBusyId.set(null);
    }
  }

  protected async downloadTestDrivePdf(td: TestDrive): Promise<void> {
    this.pdfBusyId.set(td._id);
    try {
      const car =
        this.cars().find((c) => c._id === td.carId) ||
        this.cars().find((c) => c.modelName.toLowerCase() === td.carName.toLowerCase()) ||
        null;
      const file = await this.receipt.downloadTestDrivePass(td, car);
      this.showFeedback('success', `Downloaded ${file}.`);
    } finally {
      this.pdfBusyId.set(null);
    }
  }

  protected has3dModel(car: Car): boolean {
    return Boolean(car.model3dUrl && car.model3dUrl.trim());
  }

  protected openModel3dModal(car: Car): void {
    this.model3dCar.set(car);
    this.model3dDraftUrl = car.model3dUrl || '';
    this.quickModelFile.set(null);
    this.quickModelError.set('');
    this.confirmRemove3d.set(false);
  }

  protected closeModel3dModal(): void {
    this.model3dCar.set(null);
    this.quickModelFile.set(null);
    this.quickModelError.set('');
    this.confirmRemove3d.set(false);
  }

  protected onQuickModelFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.quickModelError.set('');
    if (!file) {
      this.quickModelFile.set(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      this.quickModelError.set('Only .glb and .gltf files are allowed.');
      this.quickModelFile.set(null);
      input.value = '';
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      this.quickModelError.set(
        `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB (exceeds 500 MB upload limit). Place it in Frontend/public/models/ and link it by URL.`
      );
      this.quickModelFile.set(null);
      input.value = '';
      return;
    }
    this.quickModelFile.set(file);
  }

  protected saveQuickModel3d(): void {
    const car = this.model3dCar();
    if (!car) return;
    const oldUrl = resolveCarModel3dUrl(car.model3dUrl);
    const file = this.quickModelFile();
    let body: Partial<Car> | FormData;
    if (file) {
      const fd = new FormData();
      fd.append('model3d', file, file.name);
      body = fd;
    } else {
      body = { model3dUrl: this.model3dDraftUrl.trim() };
    }
    this.savingModel3d.set(true);
    this.api.updateCar(car._id, body).subscribe({
      next: (updated) => {
        if (oldUrl) this.modelCache.evict(oldUrl);
        const newUrl = resolveCarModel3dUrl(updated.model3dUrl);
        if (newUrl) this.modelCache.evict(newUrl);
        this.cars.update((list) =>
          list.map((c) => (c._id === car._id ? { ...c, model3dUrl: updated.model3dUrl || '' } : c))
        );
        this.savingModel3d.set(false);
        this.closeModel3dModal();
        this.showFeedback(
          'success',
          updated.model3dUrl
            ? `3D model updated for ${car.modelName} (3D Available).`
            : `${car.modelName} marked as 3D Not Available.`
        );
      },
      error: (err) => {
        this.savingModel3d.set(false);
        this.showFeedback('error', err?.error?.message || 'Unable to update 3D model.');
      },
    });
  }

  protected removeQuickModel3d(): void {
    const car = this.model3dCar();
    if (!car) return;
    if (!this.confirmRemove3d()) {
      this.confirmRemove3d.set(true);
      return;
    }
    const rawOld = (car.model3dUrl || '').trim();
    const oldUrl = resolveCarModel3dUrl(rawOld);
    this.savingModel3d.set(true);
    this.api.updateCar(car._id, { model3dUrl: '' }).subscribe({
      next: () => {
        if (oldUrl) this.modelCache.evict(oldUrl);
        if (rawOld && rawOld !== oldUrl) this.modelCache.evict(rawOld);
        this.cars.update((list) =>
          list.map((c) => (c._id === car._id ? { ...c, model3dUrl: '' } : c))
        );
        // Re-sync live list from MongoDB so badges & studio state match server 100%
        this.api.getCars().subscribe({ next: (fresh) => this.cars.set(fresh) });
        this.savingModel3d.set(false);
        this.closeModel3dModal();
        this.showFeedback('success', `3D model removed for ${car.modelName} — marked as Not Available.`);
      },
      error: (err) => {
        this.savingModel3d.set(false);
        this.confirmRemove3d.set(false);
        this.showFeedback('error', err?.error?.message || 'Unable to clear 3D model.');
      },
    });
  }

  private showFeedback(type: 'success' | 'error', text: string): void {
    this.feedback.set({ type, text });
    setTimeout(() => {
      if (this.feedback()?.text === text) this.feedback.set(null);
    }, 4000);
  }
}
