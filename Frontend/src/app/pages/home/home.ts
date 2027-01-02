import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CompareService } from '../../services/compare.service';
import { SettingsService } from '../../services/settings.service';
import { LifestyleMatchmaker } from '../../components/lifestyle-matchmaker/lifestyle-matchmaker';
import {
  Car,
  INQUIRY_TYPES,
  formatINR,
  getCategoryBadgeClass,
  getCategoryDisplay,
  onCarImgError,
  resolveCarImage,
  sortSpotlightCars,
} from '../../models/bmw.models';

interface SpotlightPreset {
  match: string;
  transparentImage: string;
  accent: string;
  accentRgb: string;
  tagline: string;
  fallbackEngine: string;
}

interface SpotlightItem {
  car: Car;
  label: string;
  primaryImage: string;
  accent: string;
  accentRgb: string;
  tagline: string;
  fallbackEngine: string;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, FormsModule, LifestyleMatchmaker],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit {
  private readonly api = inject(ApiService);
  private readonly compareStore = inject(CompareService);
  private readonly router = inject(Router);
  protected readonly settings = inject(SettingsService);

  protected readonly allCars = signal<Car[]>([]);
  protected readonly featuredCars = signal<Car[]>([]);
  protected readonly loading = signal(true);
  protected readonly totalModels = signal(0);
  protected readonly inquiryTypes = INQUIRY_TYPES;

  // Optional visual enrichment (transparent PNG + signature accent) for flagship models;
  // any other car marked Featured by Admin is rendered dynamically using its own photo & category accent.
  private readonly spotlightPresets: SpotlightPreset[] = [
    {
      match: 'xm',
      transparentImage: '/cars/xm-car.png',
      accent: '#3CA0FF',
      accentRgb: '60, 160, 255',
      tagline:
        'An electrified V8 powerhouse sculpted exclusively by BMW M — pairing commanding presence with plug-in hybrid velocity and bespoke lounge luxury.',
      fallbackEngine: '4.4L V8 M TwinPower Turbo + Electric Motor',
    },
    {
      match: 'i5 m60',
      transparentImage: '/cars/i5-car.png',
      accent: '#00BEFF',
      accentRgb: '0, 190, 255',
      tagline:
        'All-electric M performance executive sedan engineered with dual-motor xDrive traction, adaptive suspension, and instant whisper-quiet acceleration.',
      fallbackEngine: 'Dual BMW eDrive Electric Motors (AWD)',
    },
    {
      match: '7 series',
      transparentImage: '/cars/7-series-car.png',
      accent: '#D6AA5A',
      accentRgb: '214, 170, 90',
      tagline:
        'The flagship sanctuary of modern luxury featuring executive lounge seating, iconic illuminated kidney grille, and effortless inline-6 refinement.',
      fallbackEngine: '3.0L BMW TwinPower Turbo Inline-6 Mild Hybrid',
    },
    {
      match: 'm8 competition',
      transparentImage: '/cars/m8-car.png',
      accent: '#EB323C',
      accentRgb: '235, 50, 60',
      tagline:
        'Pure grand-touring motorsport drama driven by a hand-built twin-turbo V8, M xDrive precision, and unmistakable coupé proportions.',
      fallbackEngine: '4.4L M TwinPower Turbo V8',
    },
  ];

  protected readonly activeSpotlightIndex = signal(0);
  protected readonly spotlightDirection = signal<'next' | 'prev'>('next');
  protected readonly specsModalCar = signal<Car | null>(null);

  protected readonly spotlightItems = computed<SpotlightItem[]>(() => {
    const cars = this.allCars();
    if (!cars.length) return [];
    const featured = sortSpotlightCars(cars.filter((c) => c.isFeatured));
    const list = featured.length ? featured : cars.slice(0, 4);

    return list.map((car, idx) => {
      const nameLower = car.modelName.toLowerCase();
      const preset = this.spotlightPresets.find((p) => nameLower.includes(p.match));
      const accentMeta = preset
        ? { accent: preset.accent, accentRgb: preset.accentRgb }
        : this.getCategoryAccent(car.category);

      return {
        car,
        label: `${idx + 1}. ${car.modelName}`,
        primaryImage: preset?.transparentImage || resolveCarImage(car.imageUrl),
        accent: accentMeta.accent,
        accentRgb: accentMeta.accentRgb,
        tagline:
          car.tagline?.trim() ||
          preset?.tagline ||
          car.description?.trim() ||
          'Engineered in Munich for precision, luxury, and sheer driving pleasure.',
        fallbackEngine: preset?.fallbackEngine || car.fuelType || 'BMW TwinPower Turbo',
      };
    });
  });

  protected readonly activeSpotlightItem = computed<SpotlightItem | null>(() => {
    const items = this.spotlightItems();
    if (!items.length) return null;
    const idx = Math.min(Math.max(this.activeSpotlightIndex(), 0), items.length - 1);
    return items[idx];
  });

  protected readonly activeSpotlightCar = computed<Car | null>(
    () => this.activeSpotlightItem()?.car || null
  );

  protected readonly categories = [
    {
      title: 'Luxury Sedans',
      value: 'Sedan',
      subtitle: '4 Series Gran Coupé & flagship 7 Series.',
      image: '/images/bmw7sedan.jpg',
      countLabel: 'Executive Comfort',
    },
    {
      title: 'X-Series SUV',
      value: 'SUV',
      subtitle: 'Commanding versatility from X1 through X7.',
      image: '/images/bmwx7sdrive40i.jpg',
      countLabel: 'xDrive All-Wheel',
    },
    {
      title: 'M Performance',
      value: 'M Performance',
      subtitle: 'M2, M3 Competition, E46 Heritage & M8.',
      image: '/images/bmwm8competitioncoupe.jpg',
      countLabel: 'Up to 625 hp',
    },
    {
      title: 'i-Series Electric',
      value: 'Electric',
      subtitle: 'iX1, iX3, iX xDrive40 & i5 M60 EV.',
      image: '/images/bmwi5m60.jpg',
      countLabel: 'Zero-Emission Power',
    },
  ];

  // Showroom enquiry form -> POST /api/enquiries
  protected contactName = '';
  protected contactEmail = '';
  protected contactPhone = '';
  protected inquiryType = INQUIRY_TYPES[0];
  protected contactMessage = '';
  protected readonly contactSubmitting = signal(false);
  protected readonly contactFeedback = signal<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  protected readonly formatINR = formatINR;
  protected readonly getCategoryDisplay = getCategoryDisplay;
  protected readonly getCategoryBadgeClass = getCategoryBadgeClass;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;
  private preloadedSpotlightImages: HTMLImageElement[] = [];

  ngOnInit(): void {
    this.api.getCars().subscribe({
      next: (cars) => {
        this.allCars.set(cars);
        this.totalModels.set(cars.length);
        const featured = sortSpotlightCars(cars.filter((c) => c.isFeatured));
        this.featuredCars.set((featured.length ? featured : cars).slice(0, 6));
        this.activeSpotlightIndex.set(0);
        this.preloadSpotlightImages();
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private getCategoryAccent(category?: string): { accent: string; accentRgb: string } {
    const c = (category || '').toLowerCase();
    if (c.includes('m performance')) return { accent: '#EB323C', accentRgb: '235, 50, 60' };
    if (c.includes('electric')) return { accent: '#00BEFF', accentRgb: '0, 190, 255' };
    if (c.includes('hybrid')) return { accent: '#3CA0FF', accentRgb: '60, 160, 255' };
    if (c.includes('suv')) return { accent: '#4FA8FF', accentRgb: '79, 168, 255' };
    return { accent: '#D6AA5A', accentRgb: '214, 170, 90' };
  }

  protected selectSpotlight(index: number): void {
    const current = this.activeSpotlightIndex();
    if (index === current) return;
    this.spotlightDirection.set(index > current ? 'next' : 'prev');
    this.activeSpotlightIndex.set(index);
  }

  protected prevSpotlight(): void {
    const len = this.spotlightItems().length;
    if (len <= 1) return;
    this.spotlightDirection.set('prev');
    this.activeSpotlightIndex.update((i) => (i - 1 + len) % len);
  }

  protected nextSpotlight(): void {
    const len = this.spotlightItems().length;
    if (len <= 1) return;
    this.spotlightDirection.set('next');
    this.activeSpotlightIndex.update((i) => (i + 1) % len);
  }

  protected compareSpotlight(car: Car): void {
    if (!this.compareStore.has(car._id)) {
      this.compareStore.toggle(car._id);
    }
    this.router.navigate(['/compare']);
  }

  private preloadSpotlightImages(): void {
    if (typeof Image === 'undefined') return;
    this.preloadedSpotlightImages = this.spotlightItems().map((item) => {
      const img = new Image();
      img.src = item.primaryImage;
      return img;
    });
  }

  protected spotlightImageSrc(): string {
    return this.activeSpotlightItem()?.primaryImage || '/images/hero-bmw.jpg';
  }

  protected onSpotlightImgError(event: Event, car: Car): void {
    const img = event.target as HTMLImageElement | null;
    if (!img) return;
    if (!img.dataset['spotlightFallback']) {
      img.dataset['spotlightFallback'] = 'true';
      img.src = resolveCarImage(car.imageUrl);
      return;
    }
    onCarImgError(event);
  }

  protected shortAccel(accel?: string): string {
    if (!accel) return '—';
    const m = accel.match(/(\d+(\.\d+)?\s*s)/i);
    return m ? m[1] : accel;
  }

  protected submitInquiry(): void {
    if (!this.contactName.trim() || !this.contactEmail.trim() || !this.contactMessage.trim()) {
      this.contactFeedback.set({ type: 'error', text: 'Please fill in name, email, and message.' });
      return;
    }
    this.contactSubmitting.set(true);
    this.contactFeedback.set(null);

    this.api
      .createEnquiry({
        fullName: this.contactName.trim(),
        email: this.contactEmail.trim(),
        phone: this.contactPhone.trim(),
        inquiryType: this.inquiryType,
        preferredContact: 'Phone',
        message: this.contactMessage.trim(),
      })
      .subscribe({
        next: (saved) => {
          this.contactFeedback.set({
            type: 'success',
            text: `Thank you! Ticket ${saved.ticketId} submitted to BMW Concierge.`,
          });
          this.contactName = '';
          this.contactEmail = '';
          this.contactPhone = '';
          this.contactMessage = '';
          this.contactSubmitting.set(false);
        },
        error: (err) => {
          this.contactFeedback.set({
            type: 'error',
            text: err?.error?.message || 'Unable to submit your enquiry right now.',
          });
          this.contactSubmitting.set(false);
        },
      });
  }
}
