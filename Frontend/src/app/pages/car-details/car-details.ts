import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AiAssistantService } from '../../services/ai-assistant.service';
import { CompareService } from '../../services/compare.service';
import { EngineSoundService } from '../../services/engine-sound.service';
import { SettingsService } from '../../services/settings.service';
import { OnRoadCalculator } from '../../components/on-road-calculator/on-road-calculator';
import {
  Car,
  ReviewItem,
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
  private readonly aiAssistant = inject(AiAssistantService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly compareStore = inject(CompareService);
  protected readonly sound = inject(EngineSoundService);
  protected readonly settings = inject(SettingsService);

  protected readonly car = signal<Car | null>(null);
  protected readonly allReviews = signal<ReviewItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly modelReviews = computed(() => {
    const c = this.car();
    if (!c) return [];
    const target = c.modelName.toLowerCase().trim();
    return this.allReviews().filter((r) => {
      const status = String(r.status || 'Approved').toLowerCase();
      if (status === 'hidden' || status === 'rejected') return false;
      const m = (r.carModel || '').toLowerCase().trim();
      return Boolean(m) && (m === target || m.includes(target) || target.includes(m));
    });
  });

  protected readonly reviewSummary = computed(() => {
    const c = this.car();
    if (!c) return null;
    return this.aiAssistant.summarizeCarReviews(this.allReviews(), c.modelName);
  });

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
      this.api.getReviews('Approved').subscribe({
        next: (list) => this.allReviews.set(list),
        error: () => {},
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
