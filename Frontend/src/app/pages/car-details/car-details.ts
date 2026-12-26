import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CompareService } from '../../services/compare.service';
import { EngineSoundService } from '../../services/engine-sound.service';
import { SettingsService } from '../../services/settings.service';
import { OnRoadCalculator } from '../../components/on-road-calculator/on-road-calculator';
import {
  Car,
  formatINR,
  getCategoryBadgeClass,
  getCategoryDisplay,
  getStatusClass,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

@Component({
  selector: 'app-car-details',
  imports: [RouterLink, OnRoadCalculator],
  templateUrl: './car-details.html',
  styleUrl: './car-details.css',
})
export class CarDetailsPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly compareStore = inject(CompareService);
  protected readonly sound = inject(EngineSoundService);
  protected readonly settings = inject(SettingsService);

  protected readonly car = signal<Car | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly formatINR = formatINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly getStatusClass = getStatusClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (!id) {
        this.error.set('Missing vehicle ID.');
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      this.error.set('');
      this.api.getCarById(id).subscribe({
        next: (data) => {
          this.car.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Vehicle not found in the live showroom fleet.');
          this.loading.set(false);
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.sound.stop();
  }

  protected toggleSound(car: Car): void {
    this.sound.toggle(`details-${car._id}`, car);
  }

  protected getSoundInfo(car: Car) {
    return this.sound.getProfile(car);
  }

  protected isOutOfStock(car: Car): boolean {
    return car.stock <= 0 || car.stockStatus === 'Out of Stock';
  }

  protected addToCompare(car: Car): void {
    if (!this.compareStore.has(car._id)) {
      this.compareStore.toggle(car._id);
    }
    this.router.navigate(['/compare']);
  }
}
