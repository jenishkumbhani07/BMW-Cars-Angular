import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { SettingsService } from '../../services/settings.service';
import { OnRoadCalculator } from '../../components/on-road-calculator/on-road-calculator';
import { Car, formatINR } from '../../models/bmw.models';

@Component({
  selector: 'app-emi',
  imports: [FormsModule, RouterLink, OnRoadCalculator],
  templateUrl: './emi.html',
  styleUrl: './emi.css',
})
export class Emi implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  protected readonly settings = inject(SettingsService);

  protected readonly cars = signal<Car[]>([]);
  protected readonly selectedCarId = signal('');

  protected readonly price = signal(9700000);
  protected readonly appliedCity = signal('');
  protected readonly downPaymentPct = signal(20);
  protected readonly tenureMonths = signal(60);
  protected readonly interestRate = signal(8.9);
  protected readonly tenureUnit = signal<'years' | 'months'>('years');

  protected readonly downPaymentAmount = computed(() =>
    Math.round((this.price() * this.downPaymentPct()) / 100)
  );

  protected readonly principal = computed(() => Math.max(0, this.price() - this.downPaymentAmount()));

  protected readonly monthlyEmi = computed(() => {
    const P = this.principal();
    const n = this.tenureMonths();
    const r = this.interestRate() / 12 / 100;
    if (P <= 0 || n <= 0) return 0;
    if (r === 0) return Math.round(P / n);
    const factor = Math.pow(1 + r, n);
    return Math.round((P * r * factor) / (factor - 1));
  });

  protected readonly totalPayable = computed(() => this.monthlyEmi() * this.tenureMonths());
  protected readonly totalInterest = computed(() => Math.max(0, this.totalPayable() - this.principal()));
  protected readonly totalOwnershipOutlay = computed(() => this.totalPayable() + this.downPaymentAmount());

  protected readonly principalPercent = computed(() => {
    const total = this.totalPayable();
    if (total <= 0) return 100;
    return Math.round((this.principal() / total) * 1000) / 10;
  });

  protected readonly interestPercent = computed(() =>
    Math.max(0, Math.round((100 - this.principalPercent()) * 10) / 10)
  );

  protected readonly selectedCar = computed(
    () => this.cars().find((c) => c._id === this.selectedCarId()) || null
  );

  protected readonly formatINR = formatINR;

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const presetCarId = qp.get('carId');
    const presetPrice = Number(qp.get('price'));
    const presetCity = qp.get('city');
    if (Number.isFinite(presetPrice) && presetPrice >= 1000000) {
      this.price.set(Math.min(40000000, Math.round(presetPrice)));
      if (presetCity) this.appliedCity.set(presetCity);
    }
    this.api.getCars().subscribe({
      next: (cars) => {
        const sorted = [...cars].sort((a, b) => a.price - b.price);
        this.cars.set(sorted);
        if (presetCarId) {
          const match = sorted.find((c) => c._id === presetCarId);
          if (match) {
            this.selectedCarId.set(match._id);
            if (!presetPrice || Number.isNaN(presetPrice)) {
              this.price.set(match.price);
            }
          }
        }
      },
    });
  }

  protected onApplyOnRoad(event: { price: number; city: string }): void {
    this.price.set(Math.min(40000000, Math.round(event.price)));
    this.appliedCity.set(event.city);
  }

  protected onCarSelect(carId: string): void {
    this.selectedCarId.set(carId);
    const match = this.cars().find((c) => c._id === carId);
    if (match) {
      this.price.set(match.price);
    }
  }

  protected setTenureUnit(unit: 'years' | 'months'): void {
    this.tenureUnit.set(unit);
  }

  protected onTenureSlider(val: number): void {
    if (this.tenureUnit() === 'years') {
      this.tenureMonths.set(Math.round(val * 12));
    } else {
      this.tenureMonths.set(Math.round(val));
    }
  }

  protected get tenureDisplayValue(): number {
    return this.tenureUnit() === 'years' ? this.tenureMonths() / 12 : this.tenureMonths();
  }
}
