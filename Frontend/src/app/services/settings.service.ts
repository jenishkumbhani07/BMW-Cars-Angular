import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { SystemSettings } from '../models/bmw.models';

const DEFAULT_SETTINGS: SystemSettings = {
  websiteName: 'BMW Motors India',
  contactEmail: 'concierge@bmw-motors.com',
  contactNumber: '1800 102 2269',
  roadsideAssistance: '1800 419 2269',
  address: 'BMW Studio, Bandra Kurla Complex (BKC), Mumbai, Maharashtra 400051',
  footerText: '© 2026 BMW AG / BMW India. Official Dealership Portal.',
  enableOnlineBookings: true,
  enableTestDriveBooking: true,
  enableTestDriveBookings: true,
  workingHours: 'Monday - Saturday: 09:00 AM - 08:00 PM, Sunday: 10:00 AM - 06:00 PM',
  bookingTokenAmount: '₹2,00,000',
};

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly api = inject(ApiService);

  private readonly _settings = signal<SystemSettings>(DEFAULT_SETTINGS);
  private readonly _loaded = signal(false);

  readonly settings = this._settings.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  readonly enableOnlineBookings = computed(() => this._settings().enableOnlineBookings !== false);
  readonly enableTestDriveBookings = computed(() => {
    const s = this._settings();
    if (s.enableTestDriveBookings !== undefined) return s.enableTestDriveBookings !== false;
    return s.enableTestDriveBooking !== false;
  });

  refresh(): void {
    this.api.getSettings().subscribe({
      next: (res) => this.applySettings(res),
      error: () => {
        // Keep current cached settings if backend is transiently unreachable
      },
    });
  }

  applySettings(incoming: Partial<SystemSettings>): void {
    const testDriveFlag =
      incoming.enableTestDriveBookings !== undefined
        ? incoming.enableTestDriveBookings !== false
        : incoming.enableTestDriveBooking !== undefined
          ? incoming.enableTestDriveBooking !== false
          : this._settings().enableTestDriveBooking !== false;

    const onlineFlag =
      incoming.enableOnlineBookings !== undefined
        ? incoming.enableOnlineBookings !== false
        : this._settings().enableOnlineBookings !== false;

    this._settings.set({
      ...this._settings(),
      ...incoming,
      enableOnlineBookings: onlineFlag,
      enableTestDriveBooking: testDriveFlag,
      enableTestDriveBookings: testDriveFlag,
    });
    this._loaded.set(true);
  }
}
