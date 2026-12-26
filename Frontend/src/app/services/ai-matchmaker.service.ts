import { Injectable } from '@angular/core';
import { Car, extractHorsepower, formatCompactINR, formatINR } from '../models/bmw.models';

export interface DetectedPreferenceTag {
  id: string;
  label: string;
  kind: 'budget' | 'style' | 'fuel' | 'priority';
}

export interface MatchmakerResult {
  car: Car;
  matchPct: number;
  estimatedEmi: string;
  reasons: string[];
}

export interface MatchmakerResponse {
  detectedTags: DetectedPreferenceTag[];
  fallbackNote: string;
  results: MatchmakerResult[];
}

interface ParsedIntent {
  maxBudget: number | null;
  aroundBudget: number | null;
  wantsEv: boolean;
  wantsHybrid: boolean;
  wantsLowRunningCost: boolean;
  wantsDiesel: boolean;
  wantsPetrol: boolean;
  wantsSuv: boolean;
  wantsSedan: boolean;
  wantsCoupe: boolean;
  wantsConvertible: boolean;
  wantsHatchback: boolean;
  wantsMPower: boolean;
  wantsFamily: boolean;
  minSeats: number;
  wantsCity: boolean;
  wantsHighway: boolean;
  wantsLuxury: boolean;
}

@Injectable({ providedIn: 'root' })
export class AiMatchmakerService {
  analyze(
    query: string,
    cars: Car[],
    excludedTagIds: string[] = [],
    maxResults = 3
  ): MatchmakerResponse {
    if (!cars.length) {
      return { detectedTags: [], fallbackNote: '', results: [] };
    }

    const text = String(query || '').trim().toLowerCase();
    const rawIntent = this.parseIntent(text);
    const detectedTags = this.buildTags(rawIntent);
    const excluded = new Set(excludedTagIds);

    // Apply user-dismissed tag exclusions cleanly
    const intent: ParsedIntent = {
      ...rawIntent,
      maxBudget: excluded.has('budget') ? null : rawIntent.maxBudget,
      aroundBudget: excluded.has('budget') ? null : rawIntent.aroundBudget,
      wantsEv: excluded.has('fuel-ev') ? false : rawIntent.wantsEv,
      wantsHybrid: excluded.has('fuel-hybrid') ? false : rawIntent.wantsHybrid,
      wantsDiesel: excluded.has('fuel-diesel') ? false : rawIntent.wantsDiesel,
      wantsPetrol: excluded.has('fuel-petrol') ? false : rawIntent.wantsPetrol,
      wantsLowRunningCost: excluded.has('prio-eco') ? false : rawIntent.wantsLowRunningCost,
      wantsSuv: excluded.has('style-suv') ? false : rawIntent.wantsSuv,
      wantsSedan: excluded.has('style-sedan') ? false : rawIntent.wantsSedan,
      wantsCoupe: excluded.has('style-coupe') ? false : rawIntent.wantsCoupe,
      wantsConvertible: excluded.has('style-conv') ? false : rawIntent.wantsConvertible,
      wantsHatchback: excluded.has('style-hatch') ? false : rawIntent.wantsHatchback,
      wantsMPower: excluded.has('prio-sport') ? false : rawIntent.wantsMPower,
      wantsFamily: excluded.has('prio-family') ? false : rawIntent.wantsFamily,
      minSeats: excluded.has('prio-seats') ? 0 : rawIntent.minSeats,
      wantsCity: excluded.has('prio-city') ? false : rawIntent.wantsCity,
      wantsHighway: excluded.has('prio-highway') ? false : rawIntent.wantsHighway,
      wantsLuxury: excluded.has('prio-luxury') ? false : rawIntent.wantsLuxury,
    };

    const budgetCap = intent.maxBudget ?? (intent.aroundBudget ? intent.aroundBudget * 1.15 : null);
    const anyWithinBudget =
      budgetCap === null || cars.some((c) => c.price <= budgetCap);

    let fallbackNote = '';
    if (budgetCap !== null && !anyWithinBudget) {
      fallbackNote = `No BMW model is strictly within ${formatCompactINR(budgetCap)} — showing the closest options near your budget.`;
    }

    const scored = cars.map((car) => {
      let score = 38;
      const reasons: string[] = [];
      const cat = (car.category || '').toLowerCase();
      const fuel = (car.fuelType || '').toLowerCase();
      const name = (car.modelName || '').toLowerCase();
      const seats = Number(car.seats) || 5;
      const hp = extractHorsepower(car.power);
      const isEv =
        fuel.includes('electric') || cat.includes('electric') || /\bi(4|5|7|x|x1|x3)\b/.test(name);
      const isHybrid = fuel.includes('hybrid') || cat.includes('hybrid') || /\bxm\b/.test(name);
      const isDiesel = fuel.includes('diesel');
      const isSuv = cat.includes('suv') || /\b(x1|x3|x5|x7|ix|ix1|ix3|xm)\b/.test(name);
      const isM = cat.includes('m performance') || /\b(m2|m3|m4|m8|m340|m40|m60)\b/.test(name);
      const isSedan = cat.includes('sedan') || /\b(3|4|5|7)\s*series\b/.test(name);
      const isCoupe = /\b(coupe|coupé|m2|m4|m8|4 series)\b/.test(name);
      const isConvertible = /\b(convertible|roadster|z4)\b/.test(name);

      // Budget logic
      if (intent.aroundBudget !== null) {
        const diffRatio = Math.abs(car.price - intent.aroundBudget) / intent.aroundBudget;
        if (diffRatio <= 0.18) {
          score += 32;
          reasons.push(`Right around your ${formatCompactINR(intent.aroundBudget)} target at ${formatINR(car.price)}.`);
        } else if (diffRatio <= 0.35) {
          score += 18;
          reasons.push(`Close to your ${formatCompactINR(intent.aroundBudget)} range (${formatINR(car.price)}).`);
        } else {
          score -= Math.min(34, Math.round(diffRatio * 36));
        }
      } else if (intent.maxBudget !== null) {
        if (!anyWithinBudget) {
          // Closest-option fallback: heavily favor lowest price nearest budget
          const gap = Math.abs(car.price - intent.maxBudget) / intent.maxBudget;
          score += Math.max(0, 32 - Math.round(gap * 40));
          reasons.push(`Closest BMW option near your ${formatCompactINR(intent.maxBudget)} budget (${formatINR(car.price)}).`);
        } else if (car.price <= intent.maxBudget) {
          const buffer = (intent.maxBudget - car.price) / intent.maxBudget;
          score += buffer <= 0.35 ? 32 : 22;
          reasons.push(`Comfortably within your ${formatCompactINR(intent.maxBudget)} budget at ${formatINR(car.price)}.`);
        } else {
          const overRatio = (car.price - intent.maxBudget) / intent.maxBudget;
          score -= overRatio > 0.3 ? 38 : 18;
        }
      }

      // Fuel / Running Cost
      if (intent.wantsEv || intent.wantsLowRunningCost) {
        if (isEv) {
          score += 30;
          reasons.push('All-electric eDrive keeps daily running costs very low with zero tailpipe emissions.');
        } else if (isHybrid && intent.wantsLowRunningCost) {
          score += 20;
          reasons.push('Plug-in hybrid power cuts urban fuel consumption significantly.');
        } else if (isDiesel && intent.wantsLowRunningCost) {
          score += 16;
          reasons.push('Diesel efficiency delivers strong average on highways and long commutes.');
        } else if (intent.wantsEv) {
          score -= 18;
        }
      }
      if (intent.wantsHybrid && isHybrid) {
        score += 26;
        reasons.push('Electrified hybrid setup balances silent city driving with long-range touring.');
      }
      if (intent.wantsDiesel && isDiesel) {
        score += 22;
        reasons.push('High-torque diesel engine ideal for strong fuel economy and cruising.');
      }
      if (intent.wantsPetrol && fuel.includes('petrol')) {
        score += 14;
        reasons.push('Smooth, responsive petrol TwinPower Turbo drivetrain.');
      }

      // Body Style
      if (intent.wantsSuv) {
        if (isSuv) {
          score += 26;
          reasons.push('Commanding SUV stance, higher ground clearance, and flexible boot space.');
        } else {
          score -= 12;
        }
      }
      if (intent.wantsSedan) {
        if (isSedan) {
          score += 24;
          reasons.push('Balanced executive sedan geometry with refined rear-seat comfort.');
        } else if (!intent.wantsLuxury) {
          score -= 8;
        }
      }
      if (intent.wantsCoupe) {
        if (isCoupe) {
          score += 26;
          reasons.push('Low-slung coupé profile engineered for sharp cornering and presence.');
        } else {
          score -= 8;
        }
      }
      if (intent.wantsConvertible && isConvertible) {
        score += 28;
        reasons.push('Open-top driving thrill designed for scenic weekend escapes.');
      }
      if (intent.wantsHatchback && /\b(x1|ix1|m2|2 series)\b/.test(name)) {
        score += 18;
        reasons.push('Compact city-friendly footprint with agile urban parking.');
      }

      // Purpose & Seating
      if (intent.wantsFamily || intent.minSeats >= 5) {
        const reqSeats = intent.minSeats || 5;
        if (seats >= reqSeats && (isSuv || isSedan)) {
          score += 20;
          reasons.push(`Spacious ${seats}-seat cabin easily handles family trips and luggage.`);
        } else if (seats < 4) {
          score -= 16;
        }
      }
      if (intent.wantsMPower) {
        if (isM) {
          score += 30;
          reasons.push(`M-tuned dynamics and ${car.power || `${hp} hp`} deliver true track-inspired thrills.`);
        } else if (hp >= 350) {
          score += 10;
        } else {
          score -= 10;
        }
      }
      if (intent.wantsLuxury) {
        if (/\b(7 series|x7|ix|i5|xm|m8)\b/.test(name) || isSedan) {
          score += 22;
          reasons.push('Whisper-quiet executive cabin crafted for lounge-grade comfort.');
        }
      }
      if (intent.wantsCity) {
        if (isEv || /\b(x1|ix1|ix3|4 series|3 series|i5)\b/.test(name)) {
          score += 14;
          reasons.push('Easy city maneuverability with responsive low-end torque in traffic.');
        }
      }
      if (intent.wantsHighway) {
        if (hp >= 260 || isSuv || isSedan) {
          score += 12;
          reasons.push('Planted high-speed stability built for effortless highway cruising.');
        }
      }

      // Direct model mention boost
      if (text) {
        const tokens = name.replace(/^bmw\s+/, '').split(/\s+/).filter((t) => t.length >= 2);
        if (tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(text))) {
          score += 26;
        }
      }

      if (car.stock > 0 && car.stockStatus !== 'Out of Stock') score += 4;

      if (reasons.length < 2) {
        if (car.power) reasons.push(`Produces ${car.power} paired with ${car.transmission}.`);
        reasons.push(`Ex-showroom at ${formatINR(car.price)} (${car.fuelType}).`);
      }

      return { car, rawScore: score, reasons: reasons.slice(0, 3) };
    });

    const sorted = scored.sort((a, b) => {
      if (budgetCap !== null && !anyWithinBudget) {
        return Math.abs(a.car.price - budgetCap) - Math.abs(b.car.price - budgetCap);
      }
      return b.rawScore - a.rawScore;
    });

    const count = fallbackNote ? 2 : Math.min(maxResults, sorted.length);
    const topRaw = Math.max(sorted[0]?.rawScore || 1, 65);

    const results: MatchmakerResult[] = sorted.slice(0, count).map((item, idx) => {
      const ratio = Math.max(0.25, Math.min(1, item.rawScore / topRaw));
      const matchPct = Math.max(
        68,
        Math.min(98, Math.round((fallbackNote ? 66 : 64) + ratio * 33 - idx * 3))
      );
      return {
        car: item.car,
        matchPct,
        estimatedEmi: this.estimateMonthlyEmi(item.car.price),
        reasons: item.reasons,
      };
    });

    return { detectedTags, fallbackNote, results };
  }

  private estimateMonthlyEmi(price: number): string {
    // Standard 20% down payment, 9.25% p.a. interest, 60-month tenure
    const principal = Math.max(0, price * 0.8);
    const r = 9.25 / 12 / 100;
    const n = 60;
    const emi = Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
    return `~${formatCompactINR(emi)}/mo`;
  }

  private buildTags(intent: ParsedIntent): DetectedPreferenceTag[] {
    const tags: DetectedPreferenceTag[] = [];
    if (intent.aroundBudget !== null) {
      tags.push({
        id: 'budget',
        label: `Budget: ~${formatCompactINR(intent.aroundBudget)}`,
        kind: 'budget',
      });
    } else if (intent.maxBudget !== null) {
      tags.push({
        id: 'budget',
        label: `Budget: ≤ ${formatCompactINR(intent.maxBudget)}`,
        kind: 'budget',
      });
    }
    if (intent.wantsSuv) tags.push({ id: 'style-suv', label: 'Style: SUV', kind: 'style' });
    if (intent.wantsSedan) tags.push({ id: 'style-sedan', label: 'Style: Sedan', kind: 'style' });
    if (intent.wantsCoupe) tags.push({ id: 'style-coupe', label: 'Style: Coupé', kind: 'style' });
    if (intent.wantsConvertible) tags.push({ id: 'style-conv', label: 'Style: Convertible', kind: 'style' });
    if (intent.wantsHatchback) tags.push({ id: 'style-hatch', label: 'Style: Compact / Hatch', kind: 'style' });

    if (intent.wantsEv) tags.push({ id: 'fuel-ev', label: 'Fuel: Electric (EV)', kind: 'fuel' });
    if (intent.wantsHybrid) tags.push({ id: 'fuel-hybrid', label: 'Fuel: Hybrid', kind: 'fuel' });
    if (intent.wantsDiesel) tags.push({ id: 'fuel-diesel', label: 'Fuel: Diesel', kind: 'fuel' });
    if (intent.wantsPetrol) tags.push({ id: 'fuel-petrol', label: 'Fuel: Petrol', kind: 'fuel' });

    if (intent.wantsLowRunningCost) {
      tags.push({ id: 'prio-eco', label: 'Priority: Low Running Cost', kind: 'priority' });
    }
    if (intent.wantsFamily) tags.push({ id: 'prio-family', label: 'Purpose: Family', kind: 'priority' });
    if (intent.minSeats >= 5) {
      tags.push({ id: 'prio-seats', label: `Seats: ${intent.minSeats}+`, kind: 'priority' });
    }
    if (intent.wantsMPower) tags.push({ id: 'prio-sport', label: 'Priority: Sport / M-Power', kind: 'priority' });
    if (intent.wantsLuxury) tags.push({ id: 'prio-luxury', label: 'Priority: Executive Luxury', kind: 'priority' });
    if (intent.wantsCity) tags.push({ id: 'prio-city', label: 'Drive: Daily City', kind: 'priority' });
    if (intent.wantsHighway) tags.push({ id: 'prio-highway', label: 'Drive: Highway Touring', kind: 'priority' });
    return tags;
  }

  private parseIntent(text: string): ParsedIntent {
    let maxBudget: number | null = null;
    let aroundBudget: number | null = null;

    const isAround = /\b(around|approx|about|lagbhag|aas\s*paas)\b/i.test(text);
    const crMatch = /(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/i.exec(text);
    const lakhMatch = /(\d+(?:\.\d+)?)\s*(?:l|lac|lacs|lakh|lakhs)\b/i.exec(text);

    if (crMatch) {
      const val = Number(crMatch[1]) * 10000000;
      if (isAround) aroundBudget = val;
      else maxBudget = val;
    } else if (lakhMatch) {
      const val = Number(lakhMatch[1]) * 100000;
      if (isAround) aroundBudget = val;
      else maxBudget = val;
    } else {
      const rawNum = /(?:under|budget|below|max|tak)\s*₹?\s*([\d,]{6,10})/i.exec(text);
      if (rawNum) maxBudget = Number(rawNum[1].replace(/,/g, ''));
    }

    const seatsMatch = /(\d)\s*(?:seater|seat|seats|people|person|log|logo|of)/i.exec(text);
    const minSeats = seatsMatch ? Math.min(7, Math.max(2, Number(seatsMatch[1]))) : 0;

    return {
      maxBudget,
      aroundBudget,
      wantsEv: /\b(electric|ev|battery|zero emission|i-series|charging|bijli)\b/i.test(text),
      wantsHybrid: /\b(hybrid|phev|plug-in)\b/i.test(text),
      wantsLowRunningCost: /\b(low running|running cost|economical|mileage|average\s*ach+a|ach+a\s*average|mileage\s*ach+a|cheap|save fuel|efficiency|efficient|sasta|kam\s*kharcha)\b/i.test(text),
      wantsDiesel: /\b(diesel)\b/i.test(text),
      wantsPetrol: /\b(petrol)\b/i.test(text),
      wantsSuv: /\b(suv|sav|x-series|ground clearance|offroad|tall|badi\s*gaadi)\b/i.test(text),
      wantsSedan: /\b(sedan|saloon|limousine)\b/i.test(text),
      wantsCoupe: /\b(coupe|coupé|two door|2 door|gran coupe)\b/i.test(text),
      wantsConvertible: /\b(convertible|roadster|open top|soft top|z4)\b/i.test(text),
      wantsHatchback: /\b(hatchback|hatch|compact)\b/i.test(text),
      wantsMPower: /\b(m-power|m power|m performance|track|thrill|weekend|sport|sports|fast\s*car|fast|tez|speed|drift|race|v8|powerful|josh)\b/i.test(text),
      wantsFamily: /\b(family(\s*ke\s*liye)?|parivar|kids|bach+o|spacious|parents|luggage|boot)\b/i.test(text),
      minSeats,
      wantsCity: /\b(city|daily|commute|office|urban|traffic|rozana|km)\b/i.test(text),
      wantsHighway: /\b(highway|touring|road trip|long drive|cruise|lambi)\b/i.test(text),
      wantsLuxury: /\b(luxury|executive|business|chauffeur|rear seat|comfort|aaram|flagship|vip|boss|shaandaar|premium)\b/i.test(text),
    };
  }
}
