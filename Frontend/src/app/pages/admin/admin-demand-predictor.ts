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
      background: rgba(18, 24, 38, 0.65);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 14px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.37);
    }
    .dp-m-stripe {
      height: 3px;
      background: linear-gradient(90deg, #0066ff 0%, #00d2ff 50%, #e31837 100%);
    }
    .dp-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      padding: 16px 20px;
      background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .dp-eyebrow {
      display: block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #d4af37;
      margin-bottom: 3px;
    }
    .dp-head h2 {
      margin: 0;
      font-size: 1.08rem;
      color: #ffffff;
      font-weight: 800;
    }
    .dp-sub {
      margin: 3px 0 0;
      font-size: 12px;
      color: #94a3b8;
    }
    .dp-head-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .dp-sync {
      font-size: 11px;
      color: #94a3b8;
      font-weight: 500;
      white-space: nowrap;
    }
    .dp-pill {
      font-size: 11px;
      font-weight: 700;
      color: #fcd34d;
      background: rgba(212, 175, 55, 0.14);
      border: 1px solid rgba(212, 175, 55, 0.35);
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .dp-pill.is-healthy {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.38);
      color: #6ee7b7;
    }
    .dp-healthy-card {
      margin: 16px 20px;
      padding: 16px 18px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #6ee7b7;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13.5px;
    }
    .dp-healthy-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 10px rgba(16, 185, 129, 0.7);
      flex-shrink: 0;
    }
    .dp-empty {
      padding: 24px 20px;
      font-size: 13px;
      color: #94a3b8;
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
      background: rgba(8, 11, 17, 0.52);
      border: 1px solid rgba(255, 255, 255, 0.08);
      flex-wrap: wrap;
      transition: background 0.2s ease, border-color 0.2s ease;
    }
    .dp-row.is-high {
      border-left: 3px solid #ef4444;
      background: rgba(239, 68, 68, 0.09);
    }
    .dp-row.is-watch {
      border-left: 3px solid #d4af37;
      background: rgba(212, 175, 55, 0.09);
    }
    .dp-thumb {
      width: 68px;
      height: 44px;
      border-radius: 7px;
      object-fit: cover;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: #0e131e;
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
      color: #ffffff;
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
      background: rgba(239, 68, 68, 0.18);
      color: #fca5a5;
      border-color: rgba(239, 68, 68, 0.42);
    }
    .dp-badge.watch {
      background: rgba(212, 175, 55, 0.18);
      color: #fcd34d;
      border-color: rgba(212, 175, 55, 0.42);
    }
    .dp-badge.healthy {
      background: rgba(16, 185, 129, 0.18);
      color: #6ee7b7;
      border-color: rgba(16, 185, 129, 0.42);
    }
    .dp-score {
      font-size: 11px;
      font-weight: 700;
      color: #cbd5e1;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      padding: 2px 7px;
      border-radius: 6px;
    }
    .dp-msg {
      margin: 0;
      font-size: 12.5px;
      color: #cbd5e1;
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
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.15s ease;
    }
    .dp-btn:hover:not(:disabled) {
      border-color: #00d2ff;
      color: #ffffff;
      background: rgba(0, 210, 255, 0.12);
    }
    .dp-btn-dark {
      background: linear-gradient(135deg, #1e40af, #0066ff);
      border-color: rgba(0, 210, 255, 0.35);
      color: #ffffff;
      box-shadow: 0 0 12px rgba(0, 102, 255, 0.32);
    }
    .dp-btn-dark:hover:not(:disabled) {
      box-shadow: 0 0 18px rgba(0, 210, 255, 0.45);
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
