import { Injectable, inject } from '@angular/core';
import {
  Booking,
  Car,
  ReviewItem,
  SERVICE_PACKAGES,
  ServiceBooking,
  TestDrive,
  extractHorsepower,
  formatCompactINR,
  formatINR,
} from '../models/bmw.models';
import { AiSentimentService } from './ai-sentiment.service';

export interface CompareVerdict {
  headline: string;
  summary: string;
  priceDiffLabel: string;
  badges: Array<{ label: string; winner: string }>;
}

export interface StylePresetMatch {
  id: string;
  label: string;
  paintCode: string;
  wheelId: 'standard' | 'msport' | 'competition' | 'aero';
  caliperName: 'M Blue' | 'Red' | 'Gold' | 'Black';
  lightingPreset: 'cyber' | 'daylight' | 'msport';
  reason: string;
}

export interface ServiceDiagnosis {
  recommendedType: string;
  packageName: string;
  estimatedCost: string;
  reason: string;
  confidence: 'High Match' | 'Suggested';
}

export interface ReviewSummaryResult {
  total: number;
  positivePct: number;
  avgRating: number;
  pros: string[];
  cons: string[];
  tone: 'positive' | 'neutral' | 'negative';
}

export interface DeliveryAssistantReply {
  answer: string;
  nextStep: string;
  refId?: string;
  status?: string;
}

export const AI_STYLE_PRESETS: StylePresetMatch[] = [
  {
    id: 'sporty',
    label: 'Sporty look',
    paintCode: 'C3G', // Toronto Red Metallic
    wheelId: 'msport',
    caliperName: 'Red',
    lightingPreset: 'msport',
    reason: 'Toronto Red Metallic, M-Sport Gloss Black wheels, Red calipers & Neon M-Sport stage.',
  },
  {
    id: 'stealth',
    label: 'Stealth dark',
    paintCode: '475', // Black Sapphire Metallic
    wheelId: 'msport',
    caliperName: 'Black',
    lightingPreset: 'cyber',
    reason: 'Black Sapphire Metallic, Gloss Black M wheels, Black calipers & Midnight Cyber lighting.',
  },
  {
    id: 'luxury',
    label: 'Royal luxury',
    paintCode: 'C4G', // Isle of Man Green
    wheelId: 'competition',
    caliperName: 'Gold',
    lightingPreset: 'daylight',
    reason: 'Isle of Man Green, Forged Bronze wheels, Gold calipers & Daylight Studio.',
  },
  {
    id: 'classic-m',
    label: 'Classic M',
    paintCode: 'C1K', // Marina Bay Blue
    wheelId: 'standard',
    caliperName: 'M Blue',
    lightingPreset: 'daylight',
    reason: 'Marina Bay Blue, 5-Spoke Silver wheels, M Blue calipers & Daylight Studio.',
  },
];

@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly sentiment = inject(AiSentimentService);

  // ---------------- 2. COMPARE MODELS — AI SIMPLE VERDICT ----------------
  buildCompareVerdict(cars: Car[]): CompareVerdict | null {
    if (cars.length < 2) return null;
    const [a, b] = cars;
    const hpA = extractHorsepower(a.power);
    const hpB = extractHorsepower(b.power);
    const accA = this.parseSeconds(a.acceleration);
    const accB = this.parseSeconds(b.acceleration);
    const diff = Math.abs(a.price - b.price);
    const cheaper = a.price <= b.price ? a : b;
    const pricier = a.price <= b.price ? b : a;
    const priceDiffLabel =
      diff === 0 ? 'Same ex-showroom price' : `${formatCompactINR(diff)} (${cheaper.modelName} costs less)`;

    const badges: Array<{ label: string; winner: string }> = [];
    if (hpA !== hpB && Math.max(hpA, hpB) > 0) {
      badges.push({ label: 'More Powerful', winner: hpA > hpB ? a.modelName : b.modelName });
    }
    if (accA !== null && accB !== null && accA !== accB) {
      badges.push({ label: 'Quicker 0–100', winner: accA < accB ? a.modelName : b.modelName });
    }
    if (diff > 0) {
      badges.push({ label: 'Better Value', winner: cheaper.modelName });
    }

    const trait = (car: Car, isFaster: boolean): string => {
      const cat = (car.category || '').toLowerCase();
      const fuel = (car.fuelType || '').toLowerCase();
      if (fuel.includes('electric') || cat.includes('electric')) {
        return isFaster
          ? 'faster with instant electric torque and low running costs'
          : 'quieter and more economical with zero-emission electric driving';
      }
      if (cat.includes('m performance')) {
        return isFaster ? 'faster and sportier with M-tuned dynamics' : 'focused on sharp motorsport handling';
      }
      if (cat.includes('suv') || cat.includes('hybrid')) {
        return isFaster
          ? 'stronger and quicker with commanding SUV versatility'
          : 'roomier and more comfortable for families and highway trips';
      }
      return isFaster
        ? 'quicker with composed executive dynamics'
        : 'more refined and balanced for daily comfort';
    };

    const aFaster =
      (accA !== null && accB !== null && accA < accB) ||
      (accA === null || accB === null ? hpA > hpB : false);
    const bFaster =
      (accA !== null && accB !== null && accB < accA) ||
      (accA === null || accB === null ? hpB > hpA : false);

    const headline =
      cars.length === 2
        ? `${a.modelName} vs ${b.modelName}`
        : `Comparing ${cars.length} Models (Spotlight: ${a.modelName} vs ${b.modelName})`;

    const priceSentence =
      diff === 0
        ? `Both share the exact same price of ${formatINR(a.price)}.`
        : `Price difference: ${formatCompactINR(diff)} (${pricier.modelName} is higher than ${cheaper.modelName}).`;

    const summary = `${a.modelName} is ${trait(a, aFaster)}, while ${b.modelName} is ${trait(b, bFaster)}. ${priceSentence}`;

    return { headline, summary, priceDiffLabel, badges };
  }

  // ---------------- 3. 3D STUDIO — AI STYLE PRESETS ----------------
  matchStylePreset(query: string): StylePresetMatch {
    const t = String(query || '').toLowerCase().trim();
    if (/\b(stealth|dark|black|kala|batmobile|night|shadow|aggressive|mafia)\b/.test(t)) {
      return AI_STYLE_PRESETS[1];
    }
    if (/\b(royal|luxury|classy|green|bronze|gold|elegant|rich|vip|executive|shaahi)\b/.test(t)) {
      return AI_STYLE_PRESETS[2];
    }
    if (/\b(classic|heritage|blue|silver|neela|iconic|clean|oem|stock)\b/.test(t)) {
      return AI_STYLE_PRESETS[3];
    }
    if (/\b(electric|ev|white|safed|minimal|future|futuristic|aero)\b/.test(t)) {
      return {
        id: 'future-ev',
        label: 'Future EV',
        paintCode: '300', // Alpine White
        wheelId: 'aero',
        caliperName: 'M Blue',
        lightingPreset: 'daylight',
        reason: 'Alpine White, i-Series Aero Bi-Color wheels, M Blue calipers & Daylight Studio.',
      };
    }
    if (/\b(grey|gray|wolf|modern|nardo|brooklyn|subtle)\b/.test(t)) {
      return {
        id: 'modern-grey',
        label: 'Urban Grey',
        paintCode: 'C4P', // Brooklyn Grey Metallic
        wheelId: 'msport',
        caliperName: 'Red',
        lightingPreset: 'cyber',
        reason: 'Brooklyn Grey Metallic, Gloss Black M wheels, Red calipers & Midnight Cyber.',
      };
    }
    return AI_STYLE_PRESETS[0];
  }

  // ---------------- 4. WORKSHOP SERVICES — AI PROBLEM DIAGNOSER ----------------
  diagnoseServiceIssue(rawText: string): ServiceDiagnosis | null {
    const t = String(rawText || '').toLowerCase().trim();
    if (!t || t.length < 3) return null;

    const findPkg = (needle: string, fallbackIdx = 0) =>
      SERVICE_PACKAGES.find((p) => p.name.toLowerCase().includes(needle.toLowerCase())) ||
      SERVICE_PACKAGES[fallbackIdx];

    if (/\b(ac|a\/c|air\s*con|cooling|cool|thanda|hot air|garam|blower|vent|smell|badbu|gas)\b/.test(t)) {
      const pkg = findPkg('Comprehensive Periodic Maintenance', 1);
      return {
        recommendedType: 'AC Service',
        packageName: pkg.name,
        estimatedCost: pkg.cost,
        reason:
          'Cooling or airflow symptoms point to AC refrigerant, cabin microfilter, or blower inspection — pre-selected Comprehensive Periodic Maintenance (includes cabin filter & diagnostics).',
        confidence: 'High Match',
      };
    }

    if (/\b(brake|brakes|brek|squeak|screech|pad|pads|rotor|disc|stopping|awaz|awaaz|grinding|pedal)\b/.test(t)) {
      const pkg = findPkg('Brake Pad & Rotor Performance Kit', 2);
      return {
        recommendedType: 'Brake Inspection',
        packageName: pkg.name,
        estimatedCost: pkg.cost,
        reason:
          'Braking noise or reduced bite suggests worn pads, discs, or sensors — pre-selected Brake Pad & Rotor Performance Kit for a full safety check.',
        confidence: 'High Match',
      };
    }

    if (/\b(ev|battery|charge|charging|range|voltage|motor|high voltage|bijli|km kam|slow charge)\b/.test(t)) {
      const pkg = findPkg('BMW EV High-Voltage Health Check', 3);
      return {
        recommendedType: 'EV Battery Health Check',
        packageName: pkg.name,
        estimatedCost: pkg.cost,
        reason:
          'Battery, charging, or range concerns are best checked with cell-balancing and coolant diagnostics — pre-selected BMW EV High-Voltage Health Check.',
        confidence: 'High Match',
      };
    }

    if (/\b(scratch|dent|paint|polish|ceramic|coating|interior|leather|seat|stain|clean|wash|detail|shine|ganda)\b/.test(t)) {
      const pkg = findPkg('Luxury Interior Detailing & Ceramic Shield', 4);
      return {
        recommendedType: 'Interior & Ceramic Care',
        packageName: pkg.name,
        estimatedCost: pkg.cost,
        reason:
          'Cosmetic, cabin, or paint-finish requests match Luxury Interior Detailing & Ceramic Shield.',
        confidence: 'High Match',
      };
    }

    if (/\b(oil|filter|mileage|smoke|pickup|engine|check engine|warning|vibration|vibrate|shake|alignment|tyre|tire|noise|sound|heat|heating|overheat|service|general|routine|checkup)\b/.test(t)) {
      const multiCheck = /\b(engine|warning|vibration|vibrate|shake|alignment|heat|heating|overheat|smoke|pickup)\b/.test(t);
      const pkg = multiCheck
        ? findPkg('Comprehensive Periodic Maintenance', 1)
        : findPkg('BMW Value Service & Oil Change', 0);
      return {
        recommendedType: multiCheck ? 'General Diagnostic Service' : 'General Service & Oil Change',
        packageName: pkg.name,
        estimatedCost: pkg.cost,
        reason: multiCheck
          ? 'Performance, engine warning, or vibration symptoms require full ISTA diagnostics and fluid inspection — pre-selected Comprehensive Periodic Maintenance.'
          : 'Routine upkeep and oil/filter requests match BMW Value Service & Oil Change with a 28-point safety check.',
        confidence: 'High Match',
      };
    }

    const fallbackPkg = findPkg('Comprehensive Periodic Maintenance', 1);
    return {
      recommendedType: 'General Service Inspection',
      packageName: fallbackPkg.name,
      estimatedCost: fallbackPkg.cost,
      reason:
        'Could not pinpoint a single fault keyword, so we recommend a full ISTA diagnostic inspection via Comprehensive Periodic Maintenance.',
      confidence: 'Suggested',
    };
  }

  // ---------------- 5. CAR DETAILS — AI REVIEW SUMMARY ----------------
  summarizeCarReviews(reviews: ReviewItem[], carName: string): ReviewSummaryResult | null {
    const target = carName.toLowerCase().trim();
    const matched = reviews.filter((r) => {
      const status = String(r.status || 'Approved').toLowerCase();
      if (status === 'hidden' || status === 'rejected') return false;
      const m = (r.carModel || '').toLowerCase().trim();
      if (!m) return false;
      return m === target || m.includes(target) || target.includes(m);
    });

    if (!matched.length) return null;

    const counts = this.sentiment.summarize(matched);
    const positivePct = Math.round((counts.positive / counts.all) * 100);
    const avgRating = Number(
      (matched.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / matched.length).toFixed(1)
    );

    const proThemes: Array<{ re: RegExp; label: string }> = [
      { re: /\b(fast|power|powerful|acceleration|speed|torque|performance|thrill|v8|pickup)\b/i, label: 'Strong acceleration & performance' },
      { re: /\b(comfort|comfortable|smooth|ride|suspension|rear seat|cabin|spacious|quiet|silent)\b/i, label: 'Smooth, comfortable luxury cabin' },
      { re: /\b(luxury|premium|interior|leather|quality|finish|features|tech|screen)\b/i, label: 'Premium interior & modern tech' },
      { re: /\b(handling|corner|grip|drive|driving|steering|balanced|stable|highway)\b/i, label: 'Confident handling & highway poise' },
      { re: /\b(look|looks|design|stance|head turner|gorgeous|clean|style|styling)\b/i, label: 'Striking exterior road presence' },
      { re: /\b(range|charging|mileage|efficiency|electric|ev|worth)\b/i, label: 'Impressive efficiency & ownership value' },
    ];

    const conThemes: Array<{ re: RegExp; label: string }> = [
      { re: /\b(expensive|price|pricey|cost|costly|maintenance|service)\b/i, label: 'Higher pricing or maintenance costs' },
      { re: /\b(stiff|hard|firm|bump|bumps|ground clearance|rough)\b/i, label: 'Firm suspension on rough roads' },
      { re: /\b(wait|waiting|delay|late|delivery|stock)\b/i, label: 'Longer delivery waiting periods' },
      { re: /\b(noisy|noise|vibration|heating|issue|problem|broken|tight|cramped)\b/i, label: 'Occasional cabin/hardware concerns noted' },
      { re: /\b(mileage|fuel|boot|space|rear|small)\b/i, label: 'Fuel economy or space tradeoffs noted' },
    ];

    const pros: string[] = [];
    const cons: string[] = [];

    for (const r of matched) {
      const sent = this.sentiment.analyzeReview(r);
      const txt = r.reviewText || '';
      if (sent.label === 'Positive' || r.rating >= 4) {
        for (const theme of proThemes) {
          if (theme.re.test(txt) && !pros.includes(theme.label)) pros.push(theme.label);
        }
      }
      if (sent.label === 'Negative' || sent.label === 'Neutral' || r.rating <= 3) {
        for (const theme of conThemes) {
          if (theme.re.test(txt) && !cons.includes(theme.label)) cons.push(theme.label);
        }
      }
    }

    if (pros.length === 0 && positivePct >= 50) {
      pros.push('Owners consistently praise the overall BMW driving experience.');
    }
    if (cons.length === 0) {
      cons.push('No major recurring concerns flagged by owners yet.');
    }

    return {
      total: matched.length,
      positivePct,
      avgRating,
      pros: pros.slice(0, 3),
      cons: cons.slice(0, 2),
      tone: positivePct >= 65 ? 'positive' : positivePct >= 40 ? 'neutral' : 'negative',
    };
  }

  // ---------------- 6. MY ORDER TRACKER — AI DELIVERY ASSISTANT ----------------
  answerOrderQuestion(
    question: string,
    bookings: Booking[],
    testDrives: TestDrive[],
    services: ServiceBooking[]
  ): DeliveryAssistantReply {
    const t = String(question || '').toLowerCase().trim();

    // Check test drive questions
    if (/\b(test\s*drive|drive|slot|pass)\b/.test(t) && testDrives.length) {
      const td = testDrives[0];
      return {
        answer: `Your latest test drive (${td.passId}) for ${td.carName} at ${td.dealership} is scheduled for ${td.date} at ${td.timeSlot} and is currently "${td.status}".`,
        nextStep:
          td.status === 'Confirmed'
            ? 'Please arrive 10 minutes early with your driving license and PDF pass.'
            : td.status === 'Completed'
              ? 'Hope you enjoyed the drive! You can reserve your BMW anytime.'
              : 'Our showroom team will confirm your slot shortly.',
        refId: td.passId,
        status: td.status,
      };
    }

    // Check service ticket questions
    if (/\b(service|workshop|repair|maintenance|ticket)\b/.test(t) && services.length) {
      const srv = services[0];
      return {
        answer: `Your workshop ticket ${srv.ticketId} (${srv.servicePackage}) for ${srv.carModel} on ${srv.preferredDate} at ${srv.preferredTime} is currently "${srv.status}".`,
        nextStep:
          srv.status === 'Confirmed'
            ? `Bring your vehicle to ${srv.serviceCenter} on time.`
            : srv.status === 'Completed'
              ? 'Your service has been completed and logged.'
              : 'Service advisor confirmation is in progress.',
        refId: srv.ticketId,
        status: srv.status,
      };
    }

    // Explicit booking ref lookup inside user question
    const refMatch = /bmw-\d+/i.exec(t);
    let targetBooking: Booking | undefined;
    if (refMatch) {
      targetBooking = bookings.find(
        (b) => b.bookingId.toLowerCase() === refMatch[0].toLowerCase()
      );
    }
    if (!targetBooking && bookings.length) {
      targetBooking =
        bookings.find((b) => t.includes(b.carName.toLowerCase().split(' ').slice(0, 2).join(' '))) ||
        bookings.find((b) => b.status !== 'Cancelled' && b.status !== 'Rejected') ||
        bookings[0];
    }

    if (!targetBooking) {
      if (testDrives.length) {
        const td = testDrives[0];
        return {
          answer: `You don't have an active car pre-order yet, but your test drive ${td.passId} (${td.carName}) on ${td.date} is "${td.status}".`,
          nextStep: 'Once ready, place a pre-order to track live delivery milestones here.',
          refId: td.passId,
          status: td.status,
        };
      }
      return {
        answer:
          'You currently have no pre-orders linked to this account. You can also enter a reference ID (e.g. BMW-130084) in the Track by Booking ID box.',
        nextStep: 'Explore the fleet and place a pre-order to track live delivery updates here.',
      };
    }

    const b = targetBooking;
    const st = String(b.status || '').toLowerCase();

    if (st === 'pending' || st === 'token paid') {
      return {
        answer: `Your ${b.carName} (${b.bookingId}) is currently "${b.status}". Our dealership at ${b.dealership} has received your request and is reviewing stock allocation.`,
        nextStep: 'Next step: Admin confirmation (usually within 24–48 hours). You can download your provisional PDF receipt anytime.',
        refId: b.bookingId,
        status: b.status,
      };
    }
    if (st === 'confirmed' || st === 'accepted') {
      return {
        answer: `Great news! Your ${b.carName} (${b.bookingId}) is Confirmed at ${b.dealership}. Your allocation is locked in.`,
        nextStep: 'Next step: Final balance & registration formalities before showroom handover / delivery (estimated 7–21 days depending on hub stock).',
        refId: b.bookingId,
        status: b.status,
      };
    }
    if (st === 'delivered') {
      return {
        answer: `Your ${b.carName} (${b.bookingId}) has reached "Delivered" status at ${b.dealership}!`,
        nextStep: 'Next step: Final paperwork sign-off to mark the order Completed. Enjoy your new BMW!',
        refId: b.bookingId,
        status: b.status,
      };
    }
    if (st === 'completed') {
      return {
        answer: `Your order for ${b.carName} (${b.bookingId}) is Completed. Congratulations on your BMW!`,
        nextStep: 'You can schedule your first BMW Care checkup anytime under Workshop Services.',
        refId: b.bookingId,
        status: b.status,
      };
    }
    return {
      answer: `Your booking ${b.bookingId} for ${b.carName} was marked "${b.status}".`,
      nextStep: 'Contact our concierge desk or place a new reservation if you would like to rebook.',
      refId: b.bookingId,
      status: b.status,
    };
  }

  private parseSeconds(accel?: string): number | null {
    if (!accel) return null;
    const m = /(\d+(?:\.\d+)?)\s*s/i.exec(accel);
    return m ? Number(m[1]) : null;
  }
}
