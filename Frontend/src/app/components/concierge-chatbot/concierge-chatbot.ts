import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AiMatchmakerService } from '../../services/ai-matchmaker.service';
import { SettingsService } from '../../services/settings.service';
import {
  Car,
  formatINR,
  onCarImgError,
  resolveCarImage,
} from '../../models/bmw.models';

interface ChatCarCard {
  _id: string;
  modelName: string;
  price: number;
  power?: string;
  category: string;
  imageUrl: string;
  matchPct?: number;
  estimatedEmi?: string;
  reason?: string;
}

interface ChatLinkAction {
  label: string;
  route: string;
  queryParams?: Record<string, string>;
}

interface ChatMessage {
  id: number;
  role: 'bot' | 'user';
  text: string;
  cars?: ChatCarCard[];
  links?: ChatLinkAction[];
  chips?: string[];
  time: string;
}

type FinderStep = 'idle' | 'budget' | 'category';

@Component({
  selector: 'app-concierge-chatbot',
  imports: [FormsModule, RouterLink],
  templateUrl: './concierge-chatbot.html',
  styleUrl: './concierge-chatbot.css',
})
export class ConciergeChatbot implements OnInit {
  private readonly api = inject(ApiService);
  private readonly matchmaker = inject(AiMatchmakerService);
  private readonly settings = inject(SettingsService);

  @ViewChild('scrollArea') private scrollArea?: ElementRef<HTMLDivElement>;

  protected readonly isOpen = signal(false);
  protected readonly isTyping = signal(false);
  protected readonly cars = signal<Car[]>([]);
  protected readonly messages = signal<ChatMessage[]>([]);
  protected inputText = '';

  private nextId = 1;
  private finderStep: FinderStep = 'idle';
  private chosenBudget: { label: string; min: number; max: number } | null = null;

  protected readonly initialChips = [
    'Find my BMW',
    'Book a Test Drive',
    'EMI Calculator',
    'Electric (i-Series) Models',
    'Booking Policy',
  ];

  protected readonly formatINR = formatINR;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  ngOnInit(): void {
    this.api.getCars().subscribe({
      next: (list) => this.cars.set(list),
      error: () => {
        // Fallback silently; chatbot still answers policy & nav questions
      },
    });
    this.resetChat();
  }

  protected toggleOpen(): void {
    this.isOpen.update((v) => !v);
    if (this.isOpen()) {
      this.scrollToBottom();
    }
  }

  protected closeChat(): void {
    this.isOpen.set(false);
  }

  protected resetChat(): void {
    this.nextId = 1;
    this.finderStep = 'idle';
    this.chosenBudget = null;
    this.isTyping.set(false);
    this.messages.set([
      {
        id: this.nextId++,
        role: 'bot',
        text: 'Hi! I am your AI Car Advisor. Type your budget and needs (e.g. "80 lakh, family SUV, low running cost") and I will recommend the best 2 live BMW matches.',
        chips: this.initialChips,
        time: this.nowLabel(),
      },
    ]);
  }

  protected onChipClick(chip: string): void {
    this.handleUserInput(chip);
  }

  protected sendMessage(): void {
    const text = this.inputText.trim();
    if (!text) return;
    this.inputText = '';
    this.handleUserInput(text);
  }

  private handleUserInput(raw: string): void {
    this.messages.update((list) => [
      ...list,
      { id: this.nextId++, role: 'user', text: raw, time: this.nowLabel() },
    ]);
    this.scrollToBottom();
    this.isTyping.set(true);

    setTimeout(() => {
      const reply = this.generateReply(raw);
      this.isTyping.set(false);
      this.messages.update((list) => [...list, reply]);
      this.scrollToBottom();
    }, 480);
  }

  private generateReply(raw: string): ChatMessage {
    const lower = raw.toLowerCase().trim();
    const fleet = this.cars();

    // 1. Guided "Find my BMW" Step 2 — Budget choice
    if (this.finderStep === 'budget') {
      if (lower.includes('under') || lower.includes('80l') || lower.includes('80')) {
        this.chosenBudget = { label: 'Under ₹80L', min: 0, max: 8000000 };
      } else if (lower.includes('1.5') && !lower.includes('+')) {
        this.chosenBudget = { label: '₹80L–₹1.5Cr', min: 8000000, max: 15000000 };
      } else if (lower.includes('1.5cr+') || lower.includes('above') || lower.includes('flagship')) {
        this.chosenBudget = { label: '₹1.5Cr+', min: 15000000, max: Number.MAX_SAFE_INTEGER };
      }
      if (this.chosenBudget) {
        this.finderStep = 'category';
        return this.botMsg(
          `Great choice (${this.chosenBudget.label}). Which body style or powertrain do you prefer?`,
          { chips: ['Sedan', 'SUV', 'Electric', 'M Performance'] }
        );
      }
      this.finderStep = 'idle';
    }

    // 2. Guided "Find my BMW" Step 3 — Category preference
    if (this.finderStep === 'category' && this.chosenBudget) {
      const matchedCat = lower.includes('sedan')
        ? 'Sedan'
        : lower.includes('suv')
          ? 'SUV'
          : lower.includes('electr') || lower.includes('ev') || lower.includes('i-series')
            ? 'Electric'
            : lower.includes('m ') || lower.includes('perf') || lower === 'm'
              ? 'M Performance'
              : '';
      if (matchedCat) {
        const budget = this.chosenBudget;
        this.finderStep = 'idle';
        this.chosenBudget = null;
        let matches = fleet.filter(
          (c) => c.category === matchedCat && c.price >= budget.min && c.price <= budget.max
        );
        let note = `Here are live ${matchedCat} matches in ${budget.label}:`;
        if (matches.length === 0) {
          matches = fleet
            .filter((c) => c.category === matchedCat)
            .sort((a, b) => a.price - b.price)
            .slice(0, 3);
          note = `No exact ${matchedCat} fell strictly inside ${budget.label}, so here are the closest live ${matchedCat} models:`;
        }
        return this.botMsg(note, {
          cars: matches.slice(0, 3).map((c) => this.toCarCard(c)),
          links: [{ label: 'Explore Full Fleet', route: '/fleet', queryParams: { category: matchedCat } }],
          chips: ['Find my BMW', 'Book a Test Drive', 'EMI Calculator'],
        });
      }
      this.finderStep = 'idle';
    }

    // 3. Exact quick-reply chip intents
    if (lower === 'find my bmw' || lower.includes('recommend') || lower.includes('suggest')) {
      this.finderStep = 'budget';
      this.chosenBudget = null;
      return this.botMsg('Let’s find your ideal BMW! First, what is your preferred budget range?', {
        chips: ['Under ₹80L', '₹80L–₹1.5Cr', '₹1.5Cr+'],
      });
    }

    if (lower.includes('test drive') || lower === 'vip drive') {
      const paused = !this.settings.enableTestDriveBookings();
      return this.botMsg(
        paused
          ? 'Test drive bookings are currently paused by the showroom. You can still browse models or contact our concierge desk for assistance.'
          : 'You can schedule a VIP Test Drive at your preferred showroom hub and pick your ideal date & time slot.',
        {
          links: paused
            ? [{ label: 'Contact Concierge', route: '/contact' }]
            : [{ label: 'Book a Test Drive', route: '/test-drive' }],
          chips: ['Find my BMW', 'Electric (i-Series) Models', 'Booking Policy'],
        }
      );
    }

    if (lower.includes('emi') || lower.includes('finance') || lower.includes('loan') || lower.includes('installment')) {
      return this.botMsg(
        'Estimate your monthly EMI with interactive sliders for ex-showroom price, down payment, tenure, and interest rate — complete with Principal vs. Interest breakdown.',
        {
          links: [{ label: 'Open EMI Calculator', route: '/emi-calculator' }],
          chips: ['Find my BMW', 'Booking Policy'],
        }
      );
    }

    if (lower.includes('electric') || lower.includes('i-series') || /\bev\b/.test(lower)) {
      const evs = fleet.filter((c) => c.category === 'Electric' || /electric/i.test(c.fuelType));
      return this.botMsg(
        evs.length
          ? `We currently have ${evs.length} all-electric BMW i-Series models in the live showroom:`
          : 'Explore our zero-emission BMW i-Series lineup in the Fleet page.',
        {
          cars: evs.slice(0, 4).map((c) => this.toCarCard(c)),
          links: [{ label: 'View All Electric Models', route: '/fleet', queryParams: { category: 'Electric' } }],
          chips: ['Find my BMW', 'Book a Test Drive'],
        }
      );
    }

    if (lower.includes('policy') || lower.includes('token') || lower.includes('tracking') || lower.includes('booking')) {
      return this.botMsg(
        'Booking Policy: Reserve any available BMW online with a ₹2,00,000 token deposit. Every order is tracked live through 4 milestones: Pending → Confirmed → Delivered → Completed inside My Tracker.',
        {
          links: [
            { label: 'Pre-Order / Reserve', route: '/pre-order' },
            { label: 'My Order Tracker', route: '/tracker' },
          ],
          chips: ['Find my BMW', 'EMI Calculator'],
        }
      );
    }

    // 3b. Natural-language budget/needs recommendation -> reuse AiMatchmakerService (top 2 matches)
    const looksLikeRecommendation =
      fleet.length > 0 &&
      /\b(lakh|lac|lacs|crore|cr|budget|family|suv|sedan|coupe|electric|ev|hybrid|diesel|petrol|running cost|mileage|average|luxury|sport|m-power|city|highway|seater|seat|under|around)\b/i.test(lower) &&
      !/(under 1 crore|under 1cr|below 1 cr|under 80)$/.test(lower);

    if (looksLikeRecommendation) {
      const mm = this.matchmaker.analyze(raw, fleet, [], 2);
      if (mm.results.length > 0) {
        const intro = mm.fallbackNote
          ? mm.fallbackNote
          : `Based on your needs, here are the best ${mm.results.length} BMW matches from our live fleet:`;
        return this.botMsg(intro, {
          cars: mm.results.map((r) => ({
            ...this.toCarCard(r.car),
            matchPct: r.matchPct,
            estimatedEmi: r.estimatedEmi,
            reason: r.reasons[0],
          })),
          links: [{ label: 'Compare Models', route: '/compare' }],
          chips: ['80 lakh, family SUV, low running cost', 'Electric city commute', 'Book a Test Drive'],
        });
      }
    }

    // 4. Budget free-text queries like "under 1 crore" / "under 80 lakh"
    if (lower.includes('under 1 crore') || lower.includes('under 1cr') || lower.includes('below 1 cr')) {
      const matches = fleet.filter((c) => c.price <= 10000000).sort((a, b) => a.price - b.price);
      return this.botMsg(`Found ${matches.length} live BMW models under ₹1 Crore:`, {
        cars: matches.slice(0, 4).map((c) => this.toCarCard(c)),
        links: [{ label: 'View Full Fleet', route: '/fleet' }],
      });
    }

    if (lower.includes('under 80')) {
      const matches = fleet.filter((c) => c.price <= 8000000).sort((a, b) => a.price - b.price);
      return this.botMsg(`Found ${matches.length} live BMW models under ₹80 Lakh:`, {
        cars: matches.slice(0, 4).map((c) => this.toCarCard(c)),
        links: [{ label: 'View Full Fleet', route: '/fleet' }],
      });
    }

    // 5. Direct model or keyword matching against live DB cars
    const modelMatches = fleet.filter((c) => {
      const name = c.modelName.toLowerCase();
      const series = c.series.toLowerCase();
      const tokens = lower.split(/\s+/).filter((t) => t.length >= 2);
      return (
        name.includes(lower) ||
        series.includes(lower) ||
        tokens.some((tok) => ['m2', 'm3', 'm4', 'm8', 'x1', 'x3', 'x5', 'x7', 'xm', 'i5', 'ix', 'ix1', 'ix3', 'e46', '740i'].includes(tok) && name.includes(tok))
      );
    });

    if (modelMatches.length > 0) {
      return this.botMsg(`Here is what I found in our live inventory for "${raw}":`, {
        cars: modelMatches.slice(0, 3).map((c) => this.toCarCard(c)),
        links: [{ label: 'Compare Models', route: '/compare' }],
        chips: ['Book a Test Drive', 'EMI Calculator'],
      });
    }

    // 6. Category & misc intents
    if (lower.includes('suv')) {
      const suvs = fleet.filter((c) => c.category === 'SUV');
      return this.botMsg('Explore our commanding BMW X-Series SUVs:', {
        cars: suvs.slice(0, 4).map((c) => this.toCarCard(c)),
        links: [{ label: 'All SUVs', route: '/fleet', queryParams: { category: 'SUV' } }],
      });
    }

    if (lower.includes('sedan')) {
      const sedans = fleet.filter((c) => c.category === 'Sedan');
      return this.botMsg('Here are our live BMW Luxury Sedans:', {
        cars: sedans.slice(0, 4).map((c) => this.toCarCard(c)),
        links: [{ label: 'All Sedans', route: '/fleet', queryParams: { category: 'Sedan' } }],
      });
    }

    if (lower.includes('hybrid')) {
      const hybrids = fleet.filter((c) => c.category === 'Hybrid' || /hybrid/i.test(c.fuelType));
      return this.botMsg('Here are our electrified BMW Hybrid flagships:', {
        cars: hybrids.map((c) => this.toCarCard(c)),
        links: [{ label: 'View Hybrids', route: '/fleet', queryParams: { category: 'Hybrid' } }],
      });
    }

    if (lower.includes('m4') || lower.includes('m performance') || lower.includes('sport') || lower.includes('coupe')) {
      const mCars = fleet.filter((c) => c.category === 'M Performance');
      return this.botMsg(
        lower.includes('m4')
          ? 'The M4 is not currently listed in live stock — here are our active BMW M Performance models:'
          : 'Unleash motorsport precision with our live BMW M Performance lineup:',
        {
          cars: mCars.slice(0, 4).map((c) => this.toCarCard(c)),
          links: [{ label: 'All M Performance', route: '/fleet', queryParams: { category: 'M Performance' } }],
        }
      );
    }

    if (lower.includes('price') || lower.includes('cheap') || lower.includes('start') || lower.includes('cost')) {
      const sorted = [...fleet].sort((a, b) => a.price - b.price);
      if (sorted.length) {
        const min = sorted[0];
        const max = sorted[sorted.length - 1];
        return this.botMsg(
          `Our live BMW lineup ranges from ${formatINR(min.price)} (${min.modelName}) up to ${formatINR(max.price)} (${max.modelName}).`,
          {
            cars: [this.toCarCard(min), this.toCarCard(max)],
            links: [{ label: 'Open EMI Calculator', route: '/emi-calculator' }],
          }
        );
      }
    }

    if (lower.includes('color') || lower.includes('paint') || lower.includes('custom') || lower.includes('3d')) {
      return this.botMsg(
        'Launch our interactive 3D BMW Studio to customize exterior metallic body paint, alloy wheels, brake calipers, window tint, and showroom lighting in real time!',
        { links: [{ label: 'Open 3D Studio', route: '/3d-studio' }] }
      );
    }

    if (lower.includes('contact') || lower.includes('phone') || lower.includes('email') || lower.includes('support') || lower.includes('address')) {
      const s = this.settings.settings();
      return this.botMsg(
        `Reach BMW Concierge at ${s.contactNumber || '1800 102 2269'} or ${s.contactEmail || 'concierge@bmw-motors.com'}. Roadside Assistance: ${s.roadsideAssistance || '1800 419 2269'}.`,
        { links: [{ label: 'Open Contact Page', route: '/contact' }] }
      );
    }

    if (lower.includes('service') || lower.includes('workshop') || lower.includes('repair')) {
      return this.botMsg('Book certified BMW Care maintenance, oil changes, brake kits, or EV battery checks online:', {
        links: [{ label: 'BMW Care Services', route: '/services' }],
      });
    }

    if (lower.includes('compare')) {
      return this.botMsg('Compare up to 3 live BMW models side by side across price, power, torque, and top speed:', {
        links: [{ label: 'Compare Models', route: '/compare' }],
      });
    }

    if (/^(hi|hello|hey|good)/.test(lower)) {
      return this.botMsg('Hello! Ask me about any BMW model, price range, EV lineup, paint customizer, or test drives.', {
        chips: this.initialChips,
      });
    }

    return this.botMsg(
      'I can help you find the right BMW, check live prices, explore electric models, calculate EMI, or explain the ₹2,00,000 booking policy. Pick an option below or try typing "SUV", "XM", or "under 1 crore".',
      { chips: this.initialChips }
    );
  }

  private toCarCard(car: Car): ChatCarCard {
    return {
      _id: car._id,
      modelName: car.modelName,
      price: car.price,
      power: car.power,
      category: car.category,
      imageUrl: car.imageUrl,
    };
  }

  private botMsg(
    text: string,
    extra?: { cars?: ChatCarCard[]; links?: ChatLinkAction[]; chips?: string[] }
  ): ChatMessage {
    return {
      id: this.nextId++,
      role: 'bot',
      text,
      cars: extra?.cars,
      links: extra?.links,
      chips: extra?.chips,
      time: this.nowLabel(),
    };
  }

  private nowLabel(): string {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.scrollArea?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 40);
  }
}
