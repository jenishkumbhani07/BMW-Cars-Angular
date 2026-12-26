import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ReceiptService } from '../../services/receipt.service';
import { SettingsService } from '../../services/settings.service';
import {
  Car,
  DRIVE_MODES,
  SHOWROOM_HUBS,
  TIME_SLOTS,
  TestDrive,
  formatINR,
  getCategoryBadgeClass,
  getCategoryDisplay,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

@Component({
  selector: 'app-test-drive',
  imports: [FormsModule, RouterLink],
  templateUrl: './test-drive.html',
  styleUrl: './test-drive.css',
})
export class TestDrivePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly receipt = inject(ReceiptService);
  protected readonly auth = inject(AuthService);
  protected readonly settings = inject(SettingsService);

  protected readonly cars = signal<Car[]>([]);
  protected readonly hubs = SHOWROOM_HUBS;
  protected readonly timeSlots = TIME_SLOTS;
  protected readonly driveModes = DRIVE_MODES;

  protected driverName = '';
  protected driverEmail = '';
  protected driverPhone = '';
  protected readonly carId = signal('');
  protected date = '';
  protected timeSlot = TIME_SLOTS[0];
  protected driveMode = DRIVE_MODES[0];
  protected dealership = SHOWROOM_HUBS[0];
  protected specialRequests = '';
  protected readonly minDate = new Date().toISOString().split('T')[0];

  protected readonly submitting = signal(false);
  protected readonly error = signal('');
  protected readonly confirmation = signal<TestDrive | null>(null);
  protected readonly downloadingPdf = signal(false);

  protected readonly selectedCar = computed(
    () => this.cars().find((c) => c._id === this.carId()) || null
  );

  protected readonly formatINR = formatINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.settings.refresh();
    const user = this.auth.currentUser();
    if (user) {
      this.driverName = user.name;
      this.driverEmail = user.email;
      this.driverPhone = user.phone || '';
    }

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    this.date = tomorrow.toISOString().split('T')[0];

    const presetCarId = this.route.snapshot.queryParamMap.get('carId');
    this.api.getCars().subscribe({
      next: (cars) => {
        const sorted = [...cars].sort((a, b) => a.price - b.price);
        this.cars.set(sorted);
        if (presetCarId && sorted.some((c) => c._id === presetCarId)) {
          this.carId.set(presetCarId);
        } else if (sorted.length) {
          this.carId.set(sorted[0]._id);
        }
      },
    });
  }

  protected submit(): void {
    if (!this.settings.enableTestDriveBookings()) {
      this.error.set('Test drive bookings are currently paused by the showroom.');
      return;
    }
    const car = this.selectedCar();
    if (
      !this.driverName.trim() ||
      !this.driverEmail.trim() ||
      !this.driverPhone.trim() ||
      !car ||
      !this.date ||
      !this.timeSlot
    ) {
      this.error.set('Please complete all required fields to schedule your test drive.');
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    this.api
      .createTestDrive({
        driverName: this.driverName.trim(),
        driverEmail: this.driverEmail.trim(),
        driverPhone: this.driverPhone.trim(),
        carId: car._id,
        carName: car.modelName,
        carSeries: car.series,
        dealership: this.dealership,
        date: this.date,
        timeSlot: this.timeSlot,
        driveMode: this.driveMode,
        specialRequests: this.specialRequests.trim(),
      })
      .subscribe({
        next: (booking) => {
          this.confirmation.set(booking);
          this.submitting.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'Unable to schedule test drive. Please try again.');
          this.submitting.set(false);
        },
      });
  }

  protected async downloadPass(td: TestDrive): Promise<void> {
    this.downloadingPdf.set(true);
    try {
      await this.receipt.downloadTestDrivePass(td, this.selectedCar());
    } finally {
      this.downloadingPdf.set(false);
    }
  }

  protected bookAnother(): void {
    this.confirmation.set(null);
    this.error.set('');
  }
}
