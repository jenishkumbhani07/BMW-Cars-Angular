import { Injectable } from '@angular/core';
import { ReviewItem } from '../models/bmw.models';

export type SentimentLabel = 'Positive' | 'Neutral' | 'Negative';

export interface SentimentAnalysis {
  label: SentimentLabel;
  score: number;
  positiveHits: string[];
  negativeHits: string[];
  needsFollowUp: boolean;
}

const POSITIVE_KEYWORDS: string[] = [
  'amazing',
  'awesome',
  'best',
  'fast',
  'smooth',
  'luxury',
  'love',
  'great',
  'excellent',
  'superb',
  'worth',
  'fantastic',
  'comfortable',
  'powerful',
  'clean',
  'happy',
  'good',
  'nice',
];

const NEGATIVE_KEYWORDS: string[] = [
  'bad',
  'worst',
  'poor',
  'issue',
  'problem',
  'delay',
  'expensive',
  'noisy',
  'stiff',
  'hard',
  'disappointed',
  'terrible',
  'broken',
  'late',
  'rude',
  'service',
  'heating',
  'vibration',
  'uncomfortable',
  'slow',
];

const NEGATION_RE = /\b(no|not|never|without|zero)\s+$/i;

@Injectable({ providedIn: 'root' })
export class AiSentimentService {
  analyze(rating: number, reviewText: string): SentimentAnalysis {
    const safeRating = Math.max(1, Math.min(5, Number(rating) || 3));
    const text = String(reviewText || '').toLowerCase();

    const positiveHits: string[] = [];
    const negativeHits: string[] = [];

    for (const kw of POSITIVE_KEYWORDS) {
      const idx = this.findKeywordIndex(text, kw);
      if (idx === -1) continue;
      const before = text.slice(Math.max(0, idx - 14), idx);
      if (NEGATION_RE.test(before)) {
        negativeHits.push(`not ${kw}`);
      } else {
        positiveHits.push(kw);
      }
    }

    for (const kw of NEGATIVE_KEYWORDS) {
      const idx = this.findKeywordIndex(text, kw);
      if (idx === -1) continue;
      const before = text.slice(Math.max(0, idx - 14), idx);
      // Phrases like "no issues" or "no problem" indicate satisfaction
      if (NEGATION_RE.test(before)) {
        continue;
      }
      negativeHits.push(kw);
    }

    let ratingScore = 0;
    if (safeRating >= 5) ratingScore = 2.6;
    else if (safeRating === 4) ratingScore = 1.5;
    else if (safeRating === 3) ratingScore = 0;
    else if (safeRating === 2) ratingScore = -1.8;
    else ratingScore = -2.8;

    const score = Number(
      (ratingScore + positiveHits.length * 0.9 - negativeHits.length * 1.0).toFixed(2)
    );

    let label: SentimentLabel = 'Neutral';
    if (score >= 1.2) label = 'Positive';
    else if (score <= -0.8) label = 'Negative';

    return {
      label,
      score,
      positiveHits,
      negativeHits,
      needsFollowUp: safeRating <= 2,
    };
  }

  analyzeReview(review: ReviewItem): SentimentAnalysis {
    return this.analyze(review.rating, review.reviewText);
  }

  summarize(reviews: ReviewItem[]): {
    all: number;
    positive: number;
    neutral: number;
    negative: number;
  } {
    let positive = 0;
    let neutral = 0;
    let negative = 0;
    for (const r of reviews) {
      const { label } = this.analyzeReview(r);
      if (label === 'Positive') positive++;
      else if (label === 'Negative') negative++;
      else neutral++;
    }
    return { all: reviews.length, positive, neutral, negative };
  }

  private findKeywordIndex(text: string, keyword: string): number {
    const match = new RegExp(`\\b${keyword}\\b`, 'i').exec(text);
    return match ? match.index : -1;
  }
}
