import { Injectable, computed, signal } from '@angular/core';

const COMPARE_KEY = 'bmw_compare_ids';
const MAX_COMPARE = 3;

@Injectable({ providedIn: 'root' })
export class CompareService {
  private readonly _selectedIds = signal<string[]>(this.readIds());

  readonly selectedIds = this._selectedIds.asReadonly();
  readonly count = computed(() => this._selectedIds().length);

  private readIds(): string[] {
    try {
      const raw = localStorage.getItem(COMPARE_KEY);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_COMPARE) : [];
    } catch {
      return [];
    }
  }

  private persist(ids: string[]): void {
    this._selectedIds.set(ids);
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage quota issues
    }
  }

  has(carId: string): boolean {
    return this._selectedIds().includes(carId);
  }

  toggle(carId: string): 'added' | 'removed' | 'full' {
    const current = this._selectedIds();
    if (current.includes(carId)) {
      this.persist(current.filter((id) => id !== carId));
      return 'removed';
    }
    if (current.length >= MAX_COMPARE) {
      return 'full';
    }
    this.persist([...current, carId]);
    return 'added';
  }

  setSlots(ids: string[]): void {
    const cleaned = Array.from(new Set(ids.filter(Boolean))).slice(0, MAX_COMPARE);
    this.persist(cleaned);
  }

  remove(carId: string): void {
    this.persist(this._selectedIds().filter((id) => id !== carId));
  }

  clear(): void {
    this.persist([]);
  }
}
