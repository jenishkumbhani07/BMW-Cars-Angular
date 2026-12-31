import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AiAssistantService } from '../../services/ai-assistant.service';
import { CompareService } from '../../services/compare.service';
import { SettingsService } from '../../services/settings.service';
import {
  Car,
  extractHorsepower,
  formatINR,
  getCategoryBadgeClass,
  getCategoryDisplay,
  getStatusClass,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

@Component({
  selector: 'app-compare',
  imports: [FormsModule, RouterLink],
  templateUrl: './compare.html',
  styleUrl: './compare.css',
})
export class Compare implements OnInit {
  private readonly api = inject(ApiService);
  private readonly aiAssistant = inject(AiAssistantService);
  private readonly compareStore = inject(CompareService);
  protected readonly settings = inject(SettingsService);

  protected readonly allCars = signal<Car[]>([]);
  protected readonly loading = signal(true);
  protected readonly slotIds = signal<string[]>(['', '', '']);

  protected readonly selectedCars = computed<Car[]>(() => {
    const carsById = new Map(this.allCars().map((c) => [c._id, c]));
    return this.slotIds()
      .map((id) => (id ? carsById.get(id) : undefined))
      .filter((c): c is Car => Boolean(c));
  });

  protected readonly maxHp = computed(() => {
    const cars = this.selectedCars();
    return cars.length ? Math.max(...cars.map((c) => extractHorsepower(c.power))) : 0;
  });

  protected readonly minPrice = computed(() => {
    const cars = this.selectedCars();
    return cars.length ? Math.min(...cars.map((c) => c.price)) : 0;
  });

  protected readonly aiVerdict = computed(() =>
    this.aiAssistant.buildCompareVerdict(this.selectedCars())
  );

  protected readonly formatINR = formatINR;
  protected readonly extractHorsepower = extractHorsepower;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly getStatusClass = getStatusClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.api.getCars().subscribe({
      next: (cars) => {
        const sorted = [...cars].sort((a, b) => a.price - b.price);
        this.allCars.set(sorted);
        const stored = this.compareStore.selectedIds().filter((id) => sorted.some((c) => c._id === id));
        const slots = ['', '', ''];
        if (stored.length >= 2) {
          stored.slice(0, 3).forEach((id, idx) => (slots[idx] = id));
        } else {
          const defaults = [
            sorted.find((c) => c.modelName.includes('7 Series')),
            sorted.find((c) => c.modelName.includes('M3 Competition')),
            sorted.find((c) => c.modelName.includes('i5 M60')) || sorted.find((c) => c.category === 'Electric'),
          ].filter((c): c is Car => Boolean(c));
          const merged = Array.from(new Set([...stored, ...defaults.map((d) => d._id)])).slice(0, 3);
          merged.forEach((id, idx) => (slots[idx] = id));
        }
        this.slotIds.set(slots);
        this.compareStore.setSlots(slots);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected onSlotChange(index: number, value: string): void {
    const next = [...this.slotIds()];
    next[index] = value;
    this.slotIds.set(next);
    this.compareStore.setSlots(next);
  }

  protected clearSlot(index: number): void {
    this.onSlotChange(index, '');
  }

  protected isAvailable(carId: string, currentIndex: number): boolean {
    const slots = this.slotIds();
    return !slots.some((id, idx) => idx !== currentIndex && id === carId);
  }
}
