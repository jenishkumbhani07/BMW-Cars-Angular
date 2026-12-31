import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AiAssistantService, DeliveryAssistantReply } from '../../services/ai-assistant.service';
import { AuthService } from '../../services/auth.service';
import { ReceiptService } from '../../services/receipt.service';
import {
  Booking,
  Car,
  ServiceBooking,
  TestDrive,
  formatINR,
  getStatusClass,
} from '../../models/bmw.models';

@Component({
  selector: 'app-tracker',
  imports: [FormsModule, RouterLink],
  templateUrl: './tracker.html',
  styleUrl: './tracker.css',
})
export class Tracker implements OnInit {
  private readonly api = inject(ApiService);
  private readonly aiAssistant = inject(AiAssistantService);
  private readonly receipt = inject(ReceiptService);
  protected readonly auth = inject(AuthService);

  protected readonly cars = signal<Car[]>([]);
  protected readonly bookings = signal<Booking[]>([]);
  protected readonly testDrives = signal<TestDrive[]>([]);
  protected readonly services = signal<ServiceBooking[]>([]);
  protected readonly busyPdfId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  // Quick Booking ID lookup
  protected lookupRef = '';
  protected readonly lookupResult = signal<Booking | null>(null);
  protected readonly lookupError = signal('');

  // AI Delivery Assistant
  protected aiOrderQuestion = '';
  protected readonly aiOrderReply = signal<DeliveryAssistantReply | null>(null);
  protected readonly aiOrderPrompts = [
    'Meri car kab aayegi?',
    'What is my order status?',
    'Any upcoming test drive?',
    'Service booking status?',
  ];

  // Profile editor
  protected editingProfile = false;
  protected profileName = '';
  protected profilePhone = '';
  protected readonly profileMsg = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  protected readonly steps = ['Pending', 'Confirmed', 'Delivered', 'Completed'];
  protected readonly formatINR = formatINR;
  protected readonly getStatusClass = getStatusClass;

  ngOnInit(): void {
    const user = this.auth.currentUser();
    if (user) {
      this.profileName = user.name;
      this.profilePhone = user.phone || '';
    }
    this.loadMyActivity();
  }

  protected loadMyActivity(): void {
    const user = this.auth.currentUser();
    if (!user) return;
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      cars: this.api.getCars(),
      bookings: this.api.getBookings({ userId: user.id, email: user.email }),
      testDrives: this.api.getTestDrives({ email: user.email }),
      services: this.api.getServices({ userId: user.id, email: user.email }),
    }).subscribe({
      next: ({ cars, bookings, testDrives, services }) => {
        this.cars.set(cars);
        this.bookings.set(bookings);
        this.testDrives.set(testDrives);
        this.services.set(services);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Unable to load your bookings right now. Please try again shortly.');
        this.loading.set(false);
      },
    });
  }

  protected getStepIndex(status: string): number {
    if (status === 'Token Paid') return 0;
    if (status === 'Accepted') return 1;
    return this.steps.indexOf(status);
  }

  protected lookupOrder(): void {
    const target = this.lookupRef.trim().toUpperCase();
    if (!target) return;
    this.lookupError.set('');
    this.lookupResult.set(null);
    this.api.getBookings().subscribe({
      next: (all) => {
        const match = all.find((b) => b.bookingId.toUpperCase() === target);
        if (!match) {
          this.lookupError.set(`No booking found with reference ${target}.`);
        } else {
          this.lookupResult.set(match);
        }
      },
      error: () => this.lookupError.set('Unable to query live bookings right now.'),
    });
  }

  private findCar(carId?: string, carName?: string): Car | null {
    const list = this.cars();
    return (
      (carId && list.find((c) => c._id === carId)) ||
      (carName && list.find((c) => c.modelName.toLowerCase() === carName.toLowerCase())) ||
      null
    );
  }

  protected askDeliveryAssistant(prompt?: string): void {
    if (prompt !== undefined) this.aiOrderQuestion = prompt;
    const q = this.aiOrderQuestion.trim();
    if (!q) return;
    this.aiOrderReply.set(
      this.aiAssistant.answerOrderQuestion(q, this.bookings(), this.testDrives(), this.services())
    );
  }

  protected async downloadBookingPdf(order: Booking): Promise<void> {
    this.busyPdfId.set(order._id);
    try {
      await this.receipt.downloadBookingReceipt(order, this.findCar(order.carId, order.carName));
    } finally {
      this.busyPdfId.set(null);
    }
  }

  protected async downloadTestDrivePdf(td: TestDrive): Promise<void> {
    this.busyPdfId.set(td._id);
    try {
      await this.receipt.downloadTestDrivePass(td, this.findCar(td.carId, td.carName));
    } finally {
      this.busyPdfId.set(null);
    }
  }

  protected saveProfile(): void {
    if (!this.profileName.trim()) return;
    this.profileMsg.set(null);
    this.auth.updateProfile({ name: this.profileName.trim(), phone: this.profilePhone.trim() }).subscribe({
      next: () => {
        this.editingProfile = false;
        this.profileMsg.set({ type: 'success', text: 'Profile updated successfully.' });
        setTimeout(() => this.profileMsg.set(null), 3000);
      },
      error: (err) => {
        this.profileMsg.set({
          type: 'error',
          text: err?.error?.message || 'Unable to update profile.',
        });
      },
    });
  }
}
