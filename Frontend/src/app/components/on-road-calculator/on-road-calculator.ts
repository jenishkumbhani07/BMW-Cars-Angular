import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  CITY_RTO_CONFIGS,
  CityRtoConfig,
  calculateOnRoad,
} from '../../data/city-rto-rates';
import { formatCompactINR, formatINR } from '../../models/bmw.models';

@Component({
  selector: 'app-on-road-calculator',
  imports: [FormsModule, RouterLink],
  templateUrl: './on-road-calculator.html',
  styleUrl: './on-road-calculator.css',
})
export class OnRoadCalculator {
  readonly exShowroomPrice = input.required<number>();
  readonly fuelType = input<string>('Petrol');
  readonly category = input<string>('Sedan');
  readonly carId = input<string>('');
  readonly carName = input<string>('');
  readonly showEmiLink = input<boolean>(true);
  readonly showApplyButton = input<boolean>(false);

  readonly applyOnRoad = output<{ price: number; city: string }>();

  protected readonly cities: CityRtoConfig[] = CITY_RTO_CONFIGS;
  protected readonly selectedCityId = signal<string>('gujarat'); // Default: Surat / Ahmedabad (Gujarat)
  protected readonly zeroDep = signal<boolean>(false);

  protected readonly activeCity = computed<CityRtoConfig>(
    () => this.cities.find((c) => c.id === this.selectedCityId()) || this.cities[0]
  );

  protected readonly breakdown = computed(() =>
    calculateOnRoad(
      this.exShowroomPrice(),
      this.activeCity(),
      this.fuelType(),
      this.category(),
      this.zeroDep()
    )
  );

  protected readonly cityComparisons = computed(() =>
    this.cities.map((cfg) => ({
      cfg,
      total: calculateOnRoad(
        this.exShowroomPrice(),
        cfg,
        this.fuelType(),
        this.category(),
        this.zeroDep()
      ).totalOnRoad,
    }))
  );

  protected readonly lowestCityId = computed(() => {
    const list = this.cityComparisons();
    if (!list.length) return '';
    return list.reduce((min, cur) => (cur.total < min.total ? cur : min), list[0]).cfg.id;
  });

  protected readonly formatINR = formatINR;
  protected readonly formatCompactINR = formatCompactINR;

  protected selectCity(cityId: string): void {
    this.selectedCityId.set(cityId);
  }

  protected emitApply(): void {
    this.applyOnRoad.emit({
      price: this.breakdown().totalOnRoad,
      city: `${this.activeCity().city} (${this.activeCity().state})`,
    });
  }
}
