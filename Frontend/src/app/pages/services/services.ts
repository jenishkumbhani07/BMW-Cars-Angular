import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AiAssistantService, ServiceDiagnosis } from '../../services/ai-assistant.service';
import { AuthService } from '../../services/auth.service';
import {
  Car,
  SERVICE_PACKAGES,
  SHOWROOM_HUBS,
  ServiceBooking,
  TIME_SLOTS,
} from '../../models/bmw.models';

@Component({
  selector: 'app-services',
  imports: [FormsModule],
  templateUrl: './services.html',
  styleUrl: './services.css',
})
export class ServicesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly aiAssistant = inject(AiAssistantService);
  private readonly auth = inject(AuthService);

  protected readonly packages = SERVICE_PACKAGES;
  protected readonly hubs = SHOWROOM_HUBS;
  protected readonly timeSlots = TIME_SLOTS;
  protected readonly cars = signal<Car[]>([]);

  protected carModel = '';
  protected regNumber = '';
  protected servicePackage = SERVICE_PACKAGES[0].name;
  protected estimatedCost = SERVICE_PACKAGES[0].cost;
  protected preferredDate = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
  protected readonly minDate = new Date().toISOString().split('T')[0];
  protected preferredTime = TIME_SLOTS[0];
  protected serviceCenter = SHOWROOM_HUBS[0];
  protected customerName = '';
  protected email = '';
  protected phone = '';
  protected odometer = '';
  protected notes = '';

  protected issueDescription = '';
  protected readonly diagnosis = signal<ServiceDiagnosis | null>(null);
  protected readonly issueExamples = [
    'AC cooling kam hai',
    'brake se awaz aa rahi hai',
    'EV battery range low',
    'oil change and routine checkup',
  ];

  protected readonly submitting = signal(false);
  protected readonly error = signal('');
  protected readonly confirmation = signal<ServiceBooking | null>(null);

  ngOnInit(): void {
    const user = this.auth.currentUser();
    if (user) {
      this.customerName = user.name;
      this.email = user.email;
      this.phone = user.phone || '';
    }
    this.api.getCars().subscribe({
      next: (list) => {
        this.cars.set(list);
        if (list.length) this.carModel = list[0].modelName;
      },
    });
  }

  protected pickPackage(name: string, cost: string): void {
    this.servicePackage = name;
    this.estimatedCost = cost;
  }

  protected onPackageChange(): void {
    const found = this.packages.find((p) => p.name === this.servicePackage);
    if (found) this.estimatedCost = found.cost;
  }

  protected runDiagnosis(example?: string): void {
    if (example !== undefined) this.issueDescription = example;
    const res = this.aiAssistant.diagnoseServiceIssue(this.issueDescription);
    this.diagnosis.set(res);
    if (res) {
      this.pickPackage(res.packageName, res.estimatedCost);
      if (!this.notes.trim()) {
        this.notes = `Reported issue: ${this.issueDescription.trim()} (AI Suggested: ${res.recommendedType})`;
      }
    }
  }

  protected submit(): void {
    if (!this.carModel.trim() || !this.customerName.trim() || !this.email.trim() || !this.phone.trim()) {
      this.error.set('Please complete all required service fields.');
      return;
    }
    this.submitting.set(true);
    this.error.set('');
    this.api
      .createServiceBooking({
        userId: this.auth.currentUser()?.id || '',
        carModel: this.carModel.trim(),
        regNumber: this.regNumber.trim(),
        servicePackage: this.servicePackage,
        estimatedCost: this.estimatedCost,
        preferredDate: this.preferredDate,
        preferredTime: this.preferredTime,
        serviceCenter: this.serviceCenter,
        customerName: this.customerName.trim(),
        email: this.email.trim(),
        phone: this.phone.trim(),
        odometer: this.odometer.trim(),
        notes: this.notes.trim(),
      })
      .subscribe({
        next: (saved) => {
          this.confirmation.set(saved);
          this.submitting.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'Unable to schedule service appointment.');
          this.submitting.set(false);
        },
      });
  }
}
