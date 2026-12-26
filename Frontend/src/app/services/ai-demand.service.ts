import { Injectable } from '@angular/core';
import { Booking, Car, TestDrive } from '../models/bmw.models';

export type DemandLevel = 'High Demand — Restock Now' | 'Watch Closely' | 'Healthy Stock';

export interface DemandPrediction {
  car: Car;
  bookingCount: number;
  testDriveCount: number;
  currentStock: number;
  requiredStock: number;
  shortage: number;
  demandScore: number;
  level: DemandLevel;
  suggestedRestock: number;
  alertText: string;
}

@Injectable({ providedIn: 'root' })
export class AiDemandService {
  private matchesCar(car: Car, itemCarId?: string, itemCarName?: string): boolean {
    if (itemCarId && itemCarId === car._id) return true;
    const carName = car.modelName.toLowerCase().trim();
    const target = String(itemCarName || '').toLowerCase().trim();
    if (!target) return false;
    return target === carName || target.includes(carName) || carName.includes(target);
  }

  private isNegativeStatus(status: string): boolean {
    return status === 'Cancelled' || status === 'Rejected';
  }

  predict(cars: Car[], bookings: Booking[], testDrives: TestDrive[], limit?: number): DemandPrediction[] {
    const activeBookings = bookings.filter((b) => !this.isNegativeStatus(b.status));
    const activeDrives = testDrives.filter((td) => !this.isNegativeStatus(td.status));

    const results: DemandPrediction[] = [];

    for (const car of cars) {
      const bookingCount = activeBookings.filter((b) =>
        this.matchesCar(car, b.carId, b.carName)
      ).length;
      const testDriveCount = activeDrives.filter((td) =>
        this.matchesCar(car, td.carId, td.carName)
      ).length;

      const currentStock = Math.max(0, Number(car.stock) || 0);
      const demandScore = Number((bookingCount * 3 + testDriveCount * 1.5).toFixed(1));
      const requiredStock = Math.max(3, Math.ceil(bookingCount * 1.2 + testDriveCount * 0.4));
      const shortage = requiredStock - currentStock;

      let level: DemandLevel = 'Healthy Stock';
      let suggestedRestock = 0;
      let alertText = '';

      const driveLabel = `${testDriveCount} test drive${testDriveCount === 1 ? '' : 's'}`;
      const orderLabel = `${bookingCount} pre-order${bookingCount === 1 ? '' : 's'}`;

      if (currentStock <= 2 || shortage > 0) {
        level = 'High Demand — Restock Now';
        suggestedRestock = Math.max(shortage, 2);
        const stockPhrase =
          currentStock <= 0
            ? 'OUT OF STOCK'
            : currentStock === 1
              ? 'only 1 left in stock'
              : `${currentStock} in stock vs ${requiredStock} needed`;
        alertText = `${car.modelName} — High demand (${driveLabel}, ${orderLabel}, ${stockPhrase}). Suggested action: Restock +${suggestedRestock} units.`;
      } else if (currentStock > 2 && currentStock <= 5 && demandScore >= 3) {
        level = 'Watch Closely';
        suggestedRestock = 2;
        alertText = `${car.modelName} — Low safety buffer (${driveLabel}, ${orderLabel}, ${currentStock} units in stock). Suggested action: Monitor stock (optional +2 units).`;
      } else {
        // Healthy Stock — exclude from restock priority alerts.
        continue;
      }

      results.push({
        car,
        bookingCount,
        testDriveCount,
        currentStock,
        requiredStock,
        shortage,
        demandScore,
        level,
        suggestedRestock,
        alertText,
      });
    }

    const rank: Record<DemandLevel, number> = {
      'High Demand — Restock Now': 3,
      'Watch Closely': 2,
      'Healthy Stock': 1,
    };

    const sorted = results.sort((a, b) => {
      if (rank[b.level] !== rank[a.level]) return rank[b.level] - rank[a.level];
      if (b.shortage !== a.shortage) return b.shortage - a.shortage;
      if (b.demandScore !== a.demandScore) return b.demandScore - a.demandScore;
      return a.currentStock - b.currentStock;
    });

    return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
  }
}
