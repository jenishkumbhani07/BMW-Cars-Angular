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
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);
    }
    .mm-m-stripe {
      height: 3px;
      background: linear-gradient(90deg, #0066b1 0%, #1c69d4 50%, #e31837 100%);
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
      color: #0066b1;
      margin-bottom: 6px;
    }
    .mm-head h2 {
      margin: 0;
      font-size: clamp(1.45rem, 2.3vw, 1.95rem);
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }
    .mm-sub {
      margin: 6px 0 0;
      font-size: 14px;
      color: #475569;
      max-width: 680px;
    }
    .mm-compare-btn {
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #0f172a;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .mm-compare-btn:hover {
      background: #0f172a;
      border-color: #0f172a;
      color: #ffffff;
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
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #0f172a;
      font-size: 14px;
      outline: none;
    }
    .mm-input:focus {
      background: #ffffff;
      border-color: #0f172a;
      box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.08);
    }
    .mm-btn {
      padding: 12px 22px;
      border-radius: 10px;
      border: none;
      background: #0f172a;
      color: #ffffff;
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .mm-btn:hover:not(:disabled) {
      background: #1e293b;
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
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .mm-chip:hover {
      border-color: #0f172a;
      background: #0f172a;
      color: #ffffff;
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
      color: #64748b;
    }
    .mm-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #cbd5e1;
    }
    .mm-tag.is-budget {
      background: #dcfce7;
      color: #166534;
      border-color: #86efac;
    }
    .mm-tag.is-style {
      background: #e0f2fe;
      color: #0369a1;
      border-color: #7dd3fc;
    }
    .mm-tag.is-fuel {
      background: #fef3c7;
      color: #92400e;
      border-color: #fcd34d;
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
      background: #fffbeb;
      border: 1px solid #fcd34d;
      color: #92400e;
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
      background: #ffffff;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
    }
    .mm-media {
      position: relative;
      aspect-ratio: 16 / 10;
      background: #e8edf2;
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
      background: #e0f2fe;
      color: #0369a1;
      border: 1px solid #7dd3fc;
      font-size: 11px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .mm-pct.high {
      background: #dcfce7;
      color: #166534;
      border-color: #86efac;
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
      color: #0f172a;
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
      color: #0f172a;
    }
    .mm-emi {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: #0066b1;
    }
    .mm-spec-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
    }
    .mm-spec-grid > div {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
    }
    .mm-spec-grid span {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      font-weight: 700;
    }
    .mm-spec-grid strong {
      font-size: 11.5px;
      color: #0f172a;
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
      color: #334155;
      margin-bottom: 3px;
    }
    .mm-reasons {
      margin: 0;
      padding-left: 16px;
      color: #475569;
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
      background: #0f172a;
      color: #ffffff;
    }
    .mm-act-primary:hover {
      background: #1e293b;
    }
    .mm-act-outline {
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
    }
    .mm-act-outline:hover {
      border-color: #0f172a;
      background: #f8fafc;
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
