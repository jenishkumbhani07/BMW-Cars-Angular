import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ReceiptService } from '../../services/receipt.service';
import { SettingsService } from '../../services/settings.service';
import {
  BMW_PAINT_OPTIONS,
  BMW_WHEEL_OPTIONS,
  BmwPaintOption,
  BmwWheelOption,
  Booking,
  Car,
  PAYMENT_OPTIONS,
  SHOWROOM_HUBS,
  formatINR,
  formatINRPlain,
  getCarTokenAmount,
  getCategoryBadgeClass,
  getCategoryDisplay,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

@Component({
  selector: 'app-pre-order',
  imports: [FormsModule, RouterLink],
  templateUrl: './pre-order.html',
  styleUrl: './pre-order.css',
})
export class PreOrderPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly receipt = inject(ReceiptService);
  protected readonly auth = inject(AuthService);
  protected readonly settings = inject(SettingsService);

  protected readonly cars = signal<Car[]>([]);
  protected readonly hubs = SHOWROOM_HUBS;
  protected readonly paints = BMW_PAINT_OPTIONS;
  protected readonly wheels = BMW_WHEEL_OPTIONS;

  protected name = '';
  protected email = '';
  protected phone = '';
  protected readonly carId = signal('');
  protected dealership = SHOWROOM_HUBS[0];
  protected paymentOption = '';
  protected readonly selectedPaintName = signal(BMW_PAINT_OPTIONS[0].name);
  protected readonly selectedWheelName = signal(BMW_WHEEL_OPTIONS[0].name);
  protected readonly selectedCaliperName = signal('');
  protected readonly selectedTintLabel = signal('');
  protected readonly downloadingPdf = signal(false);

  protected readonly submitting = signal(false);
  protected readonly error = signal('');
  protected readonly confirmation = signal<Booking | null>(null);
  protected readonly copied = signal(false);

  protected readonly selectedCar = computed(
    () => this.cars().find((c) => c._id === this.carId()) || null
  );

  protected readonly isSelectedOutOfStock = computed(() => {
    const car = this.selectedCar();
    return Boolean(car && (car.stock <= 0 || car.stockStatus === 'Out of Stock'));
  });

  protected readonly selectedPaint = computed<BmwPaintOption>(
    () =>
      this.paints.find((p) => p.name.toLowerCase() === this.selectedPaintName().toLowerCase()) ||
      this.paints[0]
  );

  protected readonly selectedWheel = computed<BmwWheelOption>(
    () =>
      this.wheels.find((w) => w.name.toLowerCase() === this.selectedWheelName().toLowerCase()) ||
      this.wheels[0]
  );

  protected readonly estimatedTotal = computed(() => {
    const base = this.selectedCar()?.price || 0;
    return base + this.selectedPaint().priceAdd + this.selectedWheel().priceAdd;
  });

  protected readonly tokenAmount = computed(() => getCarTokenAmount(this.selectedCar()));

  protected readonly remainingBalance = computed(() =>
    Math.max(0, this.estimatedTotal() - this.tokenAmount())
  );

  protected readonly paymentOptions = computed(() => [
    `Token Booking (${formatINR(this.tokenAmount())})`,
    PAYMENT_OPTIONS[1],
    PAYMENT_OPTIONS[2],
  ]);

  protected onCarChange(nextId: string): void {
    this.carId.set(nextId);
    if (!this.paymentOption || this.paymentOption.startsWith('Token Booking')) {
      this.paymentOption = this.paymentOptions()[0];
    }
  }

  protected readonly formatINR = formatINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.settings.refresh();
    const user = this.auth.currentUser();
    if (user) {
      this.name = user.name;
      this.email = user.email;
      this.phone = user.phone || '';
    }

    const qp = this.route.snapshot.queryParamMap;
    const presetCarId = qp.get('carId');
    const presetPaint = qp.get('paintColor');
    const presetWheel = qp.get('wheel');

    if (presetPaint) {
      const foundPaint = this.paints.find(
        (p) => p.name.toLowerCase() === presetPaint.toLowerCase()
      );
      if (foundPaint) this.selectedPaintName.set(foundPaint.name);
    }
    if (presetWheel) {
      const foundWheel = this.wheels.find(
        (w) => w.name.toLowerCase() === presetWheel.toLowerCase() || w.id === presetWheel.toLowerCase()
      );
      if (foundWheel) this.selectedWheelName.set(foundWheel.name);
    }
    const presetCaliper = qp.get('caliper');
    const presetTint = qp.get('tint');
    if (presetCaliper) this.selectedCaliperName.set(presetCaliper);
    if (presetTint) this.selectedTintLabel.set(presetTint);

    this.api.getCars().subscribe({
      next: (cars) => {
        const sorted = [...cars].sort((a, b) => a.price - b.price);
        this.cars.set(sorted);
        const presetMatch = presetCarId ? sorted.find((c) => c._id === presetCarId) : undefined;
        if (presetMatch && presetMatch.stock > 0 && presetMatch.stockStatus !== 'Out of Stock') {
          this.carId.set(presetMatch._id);
        } else {
          const firstAvailable = sorted.find(
            (c) => c.stock > 0 && c.stockStatus !== 'Out of Stock'
          );
          if (firstAvailable) {
            this.carId.set(firstAvailable._id);
          } else if (sorted.length) {
            this.carId.set(sorted[0]._id);
          }
        }
        this.paymentOption = this.paymentOptions()[0];
      },
    });
  }

  protected submit(): void {
    if (!this.settings.enableOnlineBookings()) {
      this.error.set('Online bookings are currently paused by the showroom.');
      return;
    }
    const car = this.selectedCar();
    if (!this.name.trim() || !this.email.trim() || !this.phone.trim() || !car) {
      this.error.set('Please complete all required reservation fields.');
      return;
    }
    if (this.isSelectedOutOfStock()) {
      this.error.set('This BMW model is currently out of stock. Please contact concierge or select another model.');
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    const configParts = [
      `${this.selectedPaint().name} (${this.selectedPaint().code})`,
      this.selectedWheel().name,
    ];
    if (this.selectedCaliperName()) configParts.push(`Caliper: ${this.selectedCaliperName()}`);
    if (this.selectedTintLabel()) configParts.push(`Tint: ${this.selectedTintLabel()}`);
    const paintSummary = configParts.join(' · ');

    this.api
      .createBooking({
        carId: car._id,
        carName: car.modelName,
        price: formatINRPlain(this.estimatedTotal()),
        tokenAmount: this.tokenAmount(),
        name: this.name.trim(),
        phone: this.phone.trim(),
        email: this.email.trim(),
        dealership: this.dealership,
        paymentOption: this.paymentOption || this.paymentOptions()[0],
        paintColor: paintSummary,
        userId: this.auth.currentUser()?.id || '',
      })
      .subscribe({
        next: (order) => {
          this.confirmation.set(order);
          this.submitting.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'Unable to place pre-order. Please try again.');
          this.submitting.set(false);
        },
      });
  }

  protected copyRef(ref: string): void {
    navigator.clipboard?.writeText(ref);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  protected async downloadReceipt(order: Booking): Promise<void> {
    this.downloadingPdf.set(true);
    try {
      await this.receipt.downloadBookingReceipt(order, this.selectedCar(), {
        paintName: `${this.selectedPaint().name} (${this.selectedPaint().code})`,
        paintPrice: this.selectedPaint().priceAdd,
        wheelName: this.selectedWheel().name,
        wheelPrice: this.selectedWheel().priceAdd,
        caliperName: this.selectedCaliperName() || undefined,
        windowTint: this.selectedTintLabel() || undefined,
      });
    } finally {
      this.downloadingPdf.set(false);
    }
  }

  protected getOrderToken(order: Booking): number {
    return order.tokenAmount !== undefined && Number.isFinite(Number(order.tokenAmount))
      ? Number(order.tokenAmount)
      : this.tokenAmount();
  }

  protected getOrderRemaining(order: Booking): number {
    const total = Number(String(order.price || '').replace(/[^0-9]/g, '')) || this.estimatedTotal();
    return Math.max(0, total - this.getOrderToken(order));
  }

  protected newOrder(): void {
    this.confirmation.set(null);
    this.copied.set(false);
    this.error.set('');
  }
}
