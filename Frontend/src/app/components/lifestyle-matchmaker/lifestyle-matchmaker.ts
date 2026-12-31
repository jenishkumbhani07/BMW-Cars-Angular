import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AiMatchmakerService,
  DetectedPreferenceTag,
  MatchmakerResult,
} from '../../services/ai-matchmaker.service';
import { CompareService } from '../../services/compare.service';
import { Car, formatINR, onCarImgError, resolveCarImage } from '../../models/bmw.models';

@Component({
  selector: 'app-lifestyle-matchmaker',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="mm-card" aria-label="AI Lifestyle Matchmaker Find My BMW">
      <div class="mm-m-stripe" aria-hidden="true"></div>
      <div class="mm-inner">
        <div class="mm-head">
          <div>
            <span class="mm-eyebrow">BMW INDIA SMART ADVISOR</span>
            <h2>Find My BMW</h2>
            <p class="mm-sub">
              Type your budget, seating, fuel preference, or driving style in English or Hinglish —
              we match your needs against live showroom inventory.
            </p>
          </div>
          @if (results().length >= 2) {
            <button type="button" class="mm-compare-btn" (click)="compareMatches()">
              Compare Selected ({{ results().length }}) &rarr;
            </button>
          }
        </div>

        <form class="mm-form" (ngSubmit)="runMatch()">
          <input
            type="text"
            class="mm-input"
            name="mmQuery"
            [(ngModel)]="queryText"
            placeholder="e.g., Family ke liye SUV under 1 Cr, daily city drive, average achha"
            aria-label="Describe your ideal BMW lifestyle"
          />
          <button type="submit" class="mm-btn" [disabled]="cars().length === 0">
            Find My Match &rarr;
          </button>
        </form>

        <div class="mm-chips">
          @for (chip of exampleChips; track chip) {
            <button type="button" class="mm-chip" (click)="useExample(chip)">
              {{ chip }}
            </button>
          }
        </div>

        @if (detectedTags().length > 0) {
          <div class="mm-tags-bar" aria-label="Detected preferences">
            <span class="mm-tags-lbl">Understood:</span>
            @for (tag of detectedTags(); track tag.id) {
              <span
                class="mm-tag"
                [class.is-budget]="tag.kind === 'budget'"
                [class.is-style]="tag.kind === 'style'"
                [class.is-fuel]="tag.kind === 'fuel'"
                [class.is-off]="excludedTagIds().includes(tag.id)"
              >
                {{ tag.label }}
                <button
                  type="button"
                  (click)="toggleTag(tag.id)"
                  [attr.aria-label]="'Toggle ' + tag.label"
                  [title]="excludedTagIds().includes(tag.id) ? 'Re-enable filter' : 'Dismiss filter'"
                >
                  {{ excludedTagIds().includes(tag.id) ? '+' : '×' }}
                </button>
              </span>
            }
          </div>
        }

        @if (fallbackNote()) {
          <div class="mm-fallback" role="status">
            <strong>Closest options near your budget:</strong> {{ fallbackNote() }}
          </div>
        }

        @if (results().length > 0) {
          <div class="mm-results" [class.cols-3]="results().length >= 3">
            @for (res of results(); track res.car._id) {
              <article class="mm-res-card">
                <div class="mm-media">
                  <img
                    [src]="resolveCarImage(res.car.imageUrl)"
                    [alt]="res.car.modelName"
                    (error)="onCarImgError($event)"
                  />
                  <span class="mm-pct" [class.high]="res.matchPct >= 88">
                    {{ res.matchPct }}% Match
                  </span>
                </div>
                <div class="mm-body">
                  <div class="mm-top-row">
                    <h3>{{ res.car.modelName }}</h3>
                    <div class="mm-price-col">
                      <strong class="tabular">{{ formatINR(res.car.price) }}</strong>
                      <span class="mm-emi tabular">Est. EMI {{ res.estimatedEmi }}</span>
                    </div>
                  </div>

                  <div class="mm-spec-grid">
                    <div><span>Fuel</span><strong>{{ res.car.fuelType }}</strong></div>
                    <div><span>Power</span><strong>{{ res.car.power || '—' }}</strong></div>
                    <div><span>0–100 km/h</span><strong>{{ res.car.acceleration || '—' }}</strong></div>
                    <div><span>Seats</span><strong>{{ res.car.seats || 5 }}</strong></div>
                  </div>

                  <div class="mm-why">
                    <span class="mm-why-lbl">Why it fits you:</span>
                    <ul class="mm-reasons">
                      @for (reason of res.reasons; track reason) {
                        <li>{{ reason }}</li>
                      }
                    </ul>
                  </div>

                  <div class="mm-actions">
                    <a
                      routerLink="/3d-studio"
                      [queryParams]="{ carId: res.car._id }"
                      class="mm-act-primary"
                    >
                      Open in 3D Studio
                    </a>
                    <a [routerLink]="['/cars', res.car._id]" class="mm-act-outline">
                      View Details
                    </a>
                  </div>
                </div>
              </article>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .mm-card {
      position: relative;
      overflow: hidden;
      background: rgba(18, 24, 38, 0.65);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 18px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.37);
    }
    .mm-m-stripe {
      height: 3px;
      background: linear-gradient(90deg, #0066ff 0%, #00d2ff 50%, #e31837 100%);
    }
    .mm-inner {
      padding: 28px;
      display: flex;
      flex-direction: column;
      gap: 15px;
    }
    .mm-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px;
      flex-wrap: wrap;
    }
    .mm-eyebrow {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: #d4af37;
      margin-bottom: 6px;
    }
    .mm-head h2 {
      margin: 0;
      font-size: clamp(1.45rem, 2.3vw, 1.95rem);
      font-weight: 800;
      color: #ffffff;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }
    .mm-sub {
      margin: 6px 0 0;
      font-size: 14px;
      color: #94a3b8;
      max-width: 680px;
    }
    .mm-compare-btn {
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid rgba(0, 210, 255, 0.35);
      background: rgba(0, 102, 255, 0.14);
      color: #38bdf8;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .mm-compare-btn:hover {
      background: linear-gradient(135deg, #1e40af, #0066ff);
      border-color: rgba(0, 210, 255, 0.55);
      color: #ffffff;
      box-shadow: 0 0 15px rgba(0, 102, 255, 0.4);
    }
    .mm-form {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .mm-input {
      flex: 1;
      min-width: 240px;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(8, 11, 17, 0.65);
      color: #f8fafc;
      font-size: 14px;
      outline: none;
    }
    .mm-input::placeholder {
      color: #64748b;
    }
    .mm-input:focus {
      background: rgba(8, 11, 17, 0.85);
      border-color: #00d2ff;
      box-shadow: 0 0 0 3px rgba(0, 210, 255, 0.15);
    }
    .mm-btn {
      padding: 12px 22px;
      border-radius: 10px;
      border: 1px solid rgba(0, 210, 255, 0.35);
      background: linear-gradient(135deg, #1e40af, #0066ff);
      color: #ffffff;
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      box-shadow: 0 0 15px rgba(0, 102, 255, 0.38);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .mm-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 0 22px rgba(0, 210, 255, 0.45);
    }
    .mm-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .mm-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .mm-chip {
      padding: 6px 13px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.05);
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .mm-chip:hover {
      border-color: #00d2ff;
      background: rgba(0, 102, 255, 0.22);
      color: #ffffff;
      box-shadow: 0 0 12px rgba(0, 210, 255, 0.25);
    }
    .mm-tags-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 7px;
    }
    .mm-tags-lbl {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #94a3b8;
    }
    .mm-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(255, 255, 255, 0.06);
      color: #cbd5e1;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .mm-tag.is-budget {
      background: rgba(16, 185, 129, 0.15);
      color: #6ee7b7;
      border-color: rgba(16, 185, 129, 0.35);
    }
    .mm-tag.is-style {
      background: rgba(0, 210, 255, 0.14);
      color: #38bdf8;
      border-color: rgba(0, 210, 255, 0.35);
    }
    .mm-tag.is-fuel {
      background: rgba(212, 175, 55, 0.15);
      color: #fcd34d;
      border-color: rgba(212, 175, 55, 0.35);
    }
    .mm-tag.is-off {
      opacity: 0.45;
      text-decoration: line-through;
    }
    .mm-tag button {
      border: none;
      background: transparent;
      color: inherit;
      font-size: 14px;
      line-height: 1;
      padding: 0;
      cursor: pointer;
      font-weight: 800;
    }
    .mm-fallback {
      padding: 10px 14px;
      border-radius: 10px;
      background: rgba(212, 175, 55, 0.12);
      border: 1px solid rgba(212, 175, 55, 0.35);
      color: #fcd34d;
      font-size: 12.5px;
    }
    .mm-results {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px;
      margin-top: 4px;
    }
    .mm-results.cols-3 {
      grid-template-columns: repeat(3, 1fr);
    }
    .mm-res-card {
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      overflow: hidden;
      background: rgba(8, 11, 17, 0.62);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.4);
      transition: transform 0.2s ease, border-color 0.2s ease;
    }
    .mm-res-card:hover {
      transform: translateY(-3px);
      border-color: rgba(0, 210, 255, 0.35);
    }
    .mm-media {
      position: relative;
      aspect-ratio: 16 / 10;
      background: #0e131e;
      overflow: hidden;
    }
    .mm-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .mm-pct {
      position: absolute;
      top: 10px;
      right: 10px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(10, 14, 23, 0.85);
      color: #38bdf8;
      border: 1px solid rgba(0, 210, 255, 0.45);
      font-size: 11px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      backdrop-filter: blur(8px);
    }
    .mm-pct.high {
      background: rgba(16, 185, 129, 0.22);
      color: #6ee7b7;
      border-color: rgba(16, 185, 129, 0.5);
    }
    .mm-body {
      padding: 15px 16px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1;
    }
    .mm-top-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .mm-body h3 {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 800;
      color: #ffffff;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .mm-price-col {
      text-align: right;
      flex-shrink: 0;
    }
    .mm-price-col strong {
      display: block;
      font-size: 13.5px;
      color: #ffffff;
    }
    .mm-emi {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: #00d2ff;
    }
    .mm-spec-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
    }
    .mm-spec-grid > div {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 7px;
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
    }
    .mm-spec-grid span {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #94a3b8;
      font-weight: 700;
    }
    .mm-spec-grid strong {
      font-size: 11.5px;
      color: #ffffff;
    }
    .mm-why {
      flex: 1;
    }
    .mm-why-lbl {
      display: block;
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #d4af37;
      margin-bottom: 3px;
    }
    .mm-reasons {
      margin: 0;
      padding-left: 16px;
      color: #cbd5e1;
      font-size: 12px;
      line-height: 1.48;
    }
    .mm-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
      margin-top: auto;
    }
    .mm-act-primary,
    .mm-act-outline {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 8px 10px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      text-align: center;
    }
    .mm-act-primary {
      background: linear-gradient(135deg, #1e40af, #0066ff);
      color: #ffffff;
      border: 1px solid rgba(0, 210, 255, 0.3);
      box-shadow: 0 0 12px rgba(0, 102, 255, 0.3);
    }
    .mm-act-primary:hover {
      box-shadow: 0 0 18px rgba(0, 210, 255, 0.45);
    }
    .mm-act-outline {
      background: rgba(255, 255, 255, 0.05);
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .mm-act-outline:hover {
      border-color: #00d2ff;
      background: rgba(0, 210, 255, 0.1);
      color: #ffffff;
    }
    @media (max-width: 1020px) {
      .mm-results.cols-3 {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (max-width: 720px) {
      .mm-inner {
        padding: 18px;
      }
      .mm-results,
      .mm-results.cols-3 {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class LifestyleMatchmaker {
  private readonly matcher = inject(AiMatchmakerService);
  private readonly compare = inject(CompareService);
  private readonly router = inject(Router);

  readonly cars = input.required<Car[]>();

  protected readonly exampleChips = [
    'Family SUV under ₹1 Cr',
    'Daily EV city commute',
    'Weekend M-Power thrill',
    'Executive luxury sedan',
  ];

  protected queryText = '';
  protected readonly detectedTags = signal<DetectedPreferenceTag[]>([]);
  protected readonly excludedTagIds = signal<string[]>([]);
  protected readonly fallbackNote = signal('');
  protected readonly results = signal<MatchmakerResult[]>([]);

  protected readonly formatINR = formatINR;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  protected useExample(chip: string): void {
    this.queryText = chip;
    this.excludedTagIds.set([]);
    this.runMatch();
  }

  protected toggleTag(tagId: string): void {
    this.excludedTagIds.update((list) =>
      list.includes(tagId) ? list.filter((id) => id !== tagId) : [...list, tagId]
    );
    this.runMatch(false);
  }

  protected runMatch(resetExcluded = true): void {
    const q = this.queryText.trim();
    if (!q || !this.cars().length) return;
    if (resetExcluded) this.excludedTagIds.set([]);
    const res = this.matcher.analyze(q, this.cars(), this.excludedTagIds(), 3);
    this.detectedTags.set(res.detectedTags);
    this.fallbackNote.set(res.fallbackNote);
    this.results.set(res.results);
  }

  protected compareMatches(): void {
    const ids = this.results().map((r) => r.car._id);
    if (ids.length < 2) return;
    this.compare.setSlots(ids);
    this.router.navigate(['/compare']);
  }
}
