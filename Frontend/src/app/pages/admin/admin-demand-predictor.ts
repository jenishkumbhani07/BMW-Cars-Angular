import { Component, computed, inject, input, output } from '@angular/core';
import { AiDemandService, DemandPrediction } from '../../services/ai-demand.service';
import { Booking, Car, TestDrive, onCarImgError, resolveCarImage } from '../../models/bmw.models';

@Component({
  selector: 'app-admin-demand-predictor',
  template: `
    <section class="dp-card" aria-label="AI Demand and Restock Predictor">
      <div class="dp-m-stripe" aria-hidden="true"></div>
      <div class="dp-head">
        <div>
          <span class="dp-eyebrow">PREDICTIVE INVENTORY INTELLIGENCE</span>
          <h2>AI Demand &amp; Restock Predictor</h2>
          <p class="dp-sub">
            Compares available stock against active pre-orders (1.2&times;) and test drives (0.4&times;) with a 3-unit minimum buffer.
          </p>
        </div>
        <div class="dp-head-meta">
          <span class="dp-sync">Auto-syncs every 25s</span>
          <span class="dp-pill" [class.is-healthy]="predictions().length === 0">
            {{
              predictions().length > 0
                ? predictions().length + ' Restock Alert' + (predictions().length === 1 ? '' : 's')
                : 'All Stock Healthy'
            }}
          </span>
        </div>
      </div>

      @if (cars().length === 0) {
        <div class="dp-empty">No cars available in the database to analyze.</div>
      } @else if (predictions().length === 0) {
        <div class="dp-healthy-card">
          <span class="dp-healthy-dot" aria-hidden="true"></span>
          <strong>All BMW models have healthy stock levels right now.</strong>
        </div>
      } @else {
        <div class="dp-list">
          @for (item of predictions(); track item.car._id) {
            <div
              class="dp-row"
              [class.is-high]="item.level === 'High Demand — Restock Now'"
              [class.is-watch]="item.level === 'Watch Closely'"
            >
              <img
                class="dp-thumb"
                [src]="resolveCarImage(item.car.imageUrl)"
                [alt]="item.car.modelName"
                (error)="onCarImgError($event)"
              />

              <div class="dp-info">
                <div class="dp-title-line">
                  <strong>{{ item.car.modelName }}</strong>
                  <span
                    class="dp-badge"
                    [class.high]="item.level === 'High Demand — Restock Now'"
                    [class.watch]="item.level === 'Watch Closely'"
                  >
                    {{ item.level }}
                  </span>
                  <span class="dp-score tabular">
                    Stock: {{ item.currentStock }} / Need: {{ item.requiredStock }}
                  </span>
                  <span class="dp-score tabular">Score: {{ item.demandScore }}</span>
                </div>
                <p class="dp-msg">{{ item.alertText }}</p>
              </div>

              <div class="dp-actions">
                <button
                  type="button"
                  class="dp-btn"
                  [disabled]="busyCarId() === item.car._id"
                  (click)="onRestock(item, 1)"
                >
                  {{ busyCarId() === item.car._id ? 'Saving…' : '+1 Stock' }}
                </button>
                <button
                  type="button"
                  class="dp-btn dp-btn-dark"
                  [disabled]="busyCarId() === item.car._id"
                  (click)="onRestock(item, item.suggestedRestock)"
                >
                  {{
                    item.level === 'High Demand — Restock Now'
                      ? 'Restock +' + item.suggestedRestock
                      : '+2 Optional'
                  }}
                </button>
              </div>
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .dp-card {
      position: relative;
      overflow: hidden;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
    }
    .dp-m-stripe {
      height: 3px;
      background: linear-gradient(90deg, #0066b1 0%, #1c69d4 50%, #e31837 100%);
    }
    .dp-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      padding: 16px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }
    .dp-eyebrow {
      display: block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #0066b1;
      margin-bottom: 3px;
    }
    .dp-head h2 {
      margin: 0;
      font-size: 1.08rem;
      color: #0f172a;
      font-weight: 800;
    }
    .dp-sub {
      margin: 3px 0 0;
      font-size: 12px;
      color: #64748b;
    }
    .dp-head-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .dp-sync {
      font-size: 11px;
      color: #64748b;
      font-weight: 500;
      white-space: nowrap;
    }
    .dp-pill {
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .dp-pill.is-healthy {
      background: #dcfce7;
      border-color: #86efac;
      color: #166534;
    }
    .dp-healthy-card {
      margin: 16px 20px;
      padding: 16px 18px;
      border-radius: 10px;
      background: #dcfce7;
      border: 1px solid #86efac;
      color: #166534;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13.5px;
    }
    .dp-healthy-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #16a34a;
      flex-shrink: 0;
    }
    .dp-empty {
      padding: 24px 20px;
      font-size: 13px;
      color: #64748b;
      text-align: center;
    }
    .dp-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px 20px;
    }
    .dp-row {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      flex-wrap: wrap;
      transition: background 0.2s ease, border-color 0.2s ease;
    }
    .dp-row.is-high {
      border-left: 3px solid #dc2626;
      background: #fef2f2;
    }
    .dp-row.is-watch {
      border-left: 3px solid #d97706;
      background: #fffbeb;
    }
    .dp-thumb {
      width: 68px;
      height: 44px;
      border-radius: 7px;
      object-fit: cover;
      border: 1px solid #e2e8f0;
      background: #e8edf2;
      flex-shrink: 0;
    }
    .dp-info {
      flex: 1;
      min-width: 240px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .dp-title-line {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .dp-title-line strong {
      font-size: 13.5px;
      color: #0f172a;
    }
    .dp-badge {
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 800;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .dp-badge.high {
      background: #fee2e2;
      color: #991b1b;
      border-color: #fca5a5;
    }
    .dp-badge.watch {
      background: #fef3c7;
      color: #92400e;
      border-color: #fcd34d;
    }
    .dp-badge.healthy {
      background: #dcfce7;
      color: #166534;
      border-color: #86efac;
    }
    .dp-score {
      font-size: 11px;
      font-weight: 700;
      color: #475569;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 2px 7px;
      border-radius: 6px;
    }
    .dp-msg {
      margin: 0;
      font-size: 12.5px;
      color: #334155;
      line-height: 1.45;
    }
    .dp-actions {
      display: flex;
      gap: 8px;
      flex-shrink: 0;
    }
    .dp-btn {
      padding: 7px 12px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.15s ease;
    }
    .dp-btn:hover:not(:disabled) {
      border-color: #0f172a;
      background: #f1f5f9;
    }
    .dp-btn-dark {
      background: #0f172a;
      border-color: #0f172a;
      color: #ffffff;
    }
    .dp-btn-dark:hover:not(:disabled) {
      background: #1e293b;
    }
    .dp-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `,
})
export class AdminDemandPredictor {
  private readonly demandSvc = inject(AiDemandService);

  readonly cars = input.required<Car[]>();
  readonly bookings = input.required<Booking[]>();
  readonly testDrives = input.required<TestDrive[]>();
  readonly busyCarId = input<string | null>(null);
  readonly restock = output<{ car: Car; delta: number }>();

  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  protected readonly predictions = computed(() =>
    this.demandSvc.predict(this.cars(), this.bookings(), this.testDrives())
  );

  protected onRestock(item: DemandPrediction, delta: number): void {
    this.restock.emit({ car: item.car, delta });
  }
}
