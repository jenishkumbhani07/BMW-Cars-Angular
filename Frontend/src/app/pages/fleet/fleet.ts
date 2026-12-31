import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CompareService } from '../../services/compare.service';
import { SettingsService } from '../../services/settings.service';
import { LifestyleMatchmaker } from '../../components/lifestyle-matchmaker/lifestyle-matchmaker';
import {
  CATEGORY_FILTERS,
  Car,
  extractHorsepower,
  formatINR,
  getCategoryBadgeClass,
  getCategoryDisplay,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

@Component({
  selector: 'app-fleet',
  imports: [FormsModule, RouterLink, LifestyleMatchmaker],
  templateUrl: './fleet.html',
  styleUrl: './fleet.css',
})
export class Fleet implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly compare = inject(CompareService);
  protected readonly settings = inject(SettingsService);

  private readonly rawCars = signal<Car[]>([]);
  protected readonly allFleetCars = signal<Car[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly toast = signal('');

  protected readonly categories = CATEGORY_FILTERS;
  protected selectedCategory = 'All';
  protected searchQuery = '';
  protected sortBy = 'price_asc';

  protected readonly cars = computed(() => {
    const list = [...this.rawCars()];
    switch (this.sortBy) {
      case 'price_desc':
        return list.sort((a, b) => b.price - a.price);
      case 'hp_desc':
        return list.sort((a, b) => extractHorsepower(b.power) - extractHorsepower(a.power));
      case 'name_asc':
        return list.sort((a, b) => a.modelName.localeCompare(b.modelName));
      default:
        return list.sort((a, b) => a.price - b.price);
    }
  });

  protected readonly formatINR = formatINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.api.getCars().subscribe({
      next: (all) => this.allFleetCars.set(all),
    });
    this.route.queryParams.subscribe((params) => {
      if (params['category']) {
        this.selectedCategory = params['category'];
      }
      if (params['search'] !== undefined) {
        this.searchQuery = params['search'];
      }
      this.loadCars();
    });
  }

  protected loadCars(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .getCars({
        search: this.searchQuery,
        category: this.selectedCategory,
      })
      .subscribe({
        next: (data) => {
          this.rawCars.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Could not load BMW models right now. Please try again shortly.');
          this.loading.set(false);
        },
      });
  }

  protected selectCategory(category: string): void {
    this.selectedCategory = category;
    this.loadCars();
  }

  protected resetFilters(): void {
    this.selectedCategory = 'All';
    this.searchQuery = '';
    this.sortBy = 'price_asc';
    this.router.navigate(['/fleet']);
    this.loadCars();
  }

  protected toggleCompare(car: Car): void {
    const result = this.compare.toggle(car._id);
    if (result === 'full') {
      this.showToast('You can compare up to 3 BMW models at once. Remove one first.');
    } else if (result === 'added') {
      this.showToast(`${car.modelName} added to Compare (${this.compare.count()}/3).`);
    } else {
      this.showToast(`${car.modelName} removed from Compare.`);
    }
  }

  private showToast(message: string): void {
    this.toast.set(message);
    setTimeout(() => {
      if (this.toast() === message) this.toast.set('');
    }, 3000);
  }
}
