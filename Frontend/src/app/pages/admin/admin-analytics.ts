import {
  AfterViewInit,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  input,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import {
  Booking,
  Car,
  TestDrive,
  formatCompactINR,
  formatINR,
  parseBookingPrice,
} from '../../models/bmw.models';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

@Component({
  selector: 'app-admin-analytics',
  template: `
    <section class="an-wrap">
      <div class="an-head">
        <div>
          <span class="adm-eyebrow">LIVE TELEMETRY &amp; REVENUE INTELLIGENCE</span>
          <h2>Analytics Overview</h2>
        </div>
        <span class="an-pill">Powered by Chart.js &middot; Live MongoDB</span>
      </div>

      <div class="an-grid">
        <div class="an-card an-wide">
          <div class="an-card-head">
            <h3>Monthly Revenue Pipeline</h3>
            <span>Booking &amp; pre-order value grouped by month (INR)</span>
          </div>
          <div class="an-canvas-box">
            <canvas #revCanvas></canvas>
          </div>
        </div>

        <div class="an-card">
          <div class="an-card-head">
            <h3>Most Booked Series</h3>
            <span>Distribution across live bookings</span>
          </div>
          <div class="an-canvas-box an-doughnut-box">
            <canvas #seriesCanvas></canvas>
          </div>
        </div>

        <div class="an-card">
          <div class="an-card-head">
            <h3>Petrol vs Electric / Hybrid Demand</h3>
            <span>Combined bookings &amp; test drives</span>
          </div>
          <div class="an-canvas-box">
            <canvas #fuelCanvas></canvas>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .an-wrap {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .an-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      flex-wrap: wrap;
    }
    .an-head h2 {
      font-size: 1.15rem;
      color: #ffffff;
    }
    .adm-eyebrow {
      display: block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #d4af37;
    }
    .an-pill {
      font-size: 11px;
      font-weight: 700;
      color: #38bdf8;
      background: rgba(0, 102, 255, 0.14);
      border: 1px solid rgba(0, 210, 255, 0.3);
      padding: 4px 10px;
      border-radius: 999px;
    }
    .an-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }
    .an-wide {
      grid-column: 1 / -1;
    }
    .an-card {
      background: rgba(18, 24, 38, 0.65);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 14px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.37);
    }
    .an-card-head h3 {
      font-size: 14.5px;
      color: #ffffff;
      margin: 0;
    }
    .an-card-head span {
      font-size: 11.5px;
      color: #94a3b8;
    }
    .an-canvas-box {
      position: relative;
      height: 250px;
      width: 100%;
    }
    .an-doughnut-box {
      height: 250px;
    }
    @media (max-width: 980px) {
      .an-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AdminAnalytics implements AfterViewInit, OnChanges, OnDestroy {
  readonly cars = input.required<Car[]>();
  readonly bookings = input.required<Booking[]>();
  readonly testDrives = input.required<TestDrive[]>();

  @ViewChild('revCanvas') private revCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('seriesCanvas') private seriesCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('fuelCanvas') private fuelCanvas?: ElementRef<HTMLCanvasElement>;

  private charts: Chart[] = [];
  private viewReady = false;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.renderCharts();
  }

  ngOnChanges(_changes: SimpleChanges): void {
    if (this.viewReady) {
      this.renderCharts();
    }
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  private destroyCharts(): void {
    for (const c of this.charts) {
      c.destroy();
    }
    this.charts = [];
  }

  private findCar(carId?: string, carName?: string): Car | undefined {
    const cars = this.cars();
    return (
      (carId && cars.find((c) => c._id === carId)) ||
      (carName && cars.find((c) => c.modelName.toLowerCase() === carName.toLowerCase())) ||
      (carName && cars.find((c) => carName.toLowerCase().includes(c.modelName.toLowerCase().replace(/^bmw\s+/i, '').split(' ')[0]))) ||
      undefined
    );
  }

  private classifySeries(carName: string, car?: Car): 'M Series' | 'X Series (SUV)' | 'i-Series (Electric)' | 'Sedan / Others' {
    const n = `${carName} ${car?.series || ''} ${car?.category || ''}`.toLowerCase();
    if (n.includes('electric') || /\bi(4|5|7|x|x1|x3)\b/.test(n)) return 'i-Series (Electric)';
    if (n.includes('m performance') || /\b(m2|m3|m4|m8|xm)\b/.test(n)) return 'M Series';
    if (n.includes('suv') || /\b(x1|x3|x5|x7)\b/.test(n)) return 'X Series (SUV)';
    return 'Sedan / Others';
  }

  private classifyFuel(carName: string, car?: Car): 'Petrol' | 'Electric' | 'Hybrid' | 'Diesel' {
    const raw = `${car?.fuelType || ''} ${car?.category || ''} ${carName}`.toLowerCase();
    if (raw.includes('electric') || /\bev\b/.test(raw) || /\bi(4|5|7|x1|x3)\b/.test(raw)) return 'Electric';
    if (raw.includes('hybrid') || raw.includes('xm')) return 'Hybrid';
    if (raw.includes('diesel')) return 'Diesel';
    return 'Petrol';
  }

  private renderCharts(): void {
    this.destroyCharts();
    const cars = this.cars();
    const bookings = this.bookings();
    const testDrives = this.testDrives();

    const commonTooltip = {
      backgroundColor: 'rgba(10, 14, 23, 0.94)',
      borderColor: 'rgba(0, 210, 255, 0.35)',
      borderWidth: 1,
      titleColor: '#ffffff',
      bodyColor: '#e2e8f0',
      padding: 10,
    };

    // 1. Monthly Revenue Pipeline (Bar + Line)
    if (this.revCanvas?.nativeElement) {
      const monthMap = new Map<string, { label: string; sortKey: number; value: number }>();
      for (const b of bookings) {
        if (b.status === 'Cancelled') continue;
        const dt = b.createdAt ? new Date(b.createdAt) : new Date();
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const label = dt.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
        const val = parseBookingPrice(b.price, cars, b.carName, b.carId);
        const existing = monthMap.get(key);
        if (existing) {
          existing.value += val;
        } else {
          monthMap.set(key, { label, sortKey: dt.getFullYear() * 100 + dt.getMonth(), value: val });
        }
      }
      const sortedMonths = Array.from(monthMap.values()).sort((a, b) => a.sortKey - b.sortKey);
      const labels = sortedMonths.length ? sortedMonths.map((m) => m.label) : ['No Active Orders'];
      const values = sortedMonths.length ? sortedMonths.map((m) => m.value) : [0];

      this.charts.push(
        new Chart(this.revCanvas.nativeElement, {
          data: {
            labels,
            datasets: [
              {
                type: 'bar',
                label: 'Pipeline Value',
                data: values,
                backgroundColor: 'rgba(0, 102, 255, 0.36)',
                borderColor: '#00d2ff',
                borderWidth: 1.5,
                borderRadius: 6,
              },
              {
                type: 'line',
                label: 'Trend',
                data: values,
                borderColor: '#00d2ff',
                backgroundColor: '#00d2ff',
                tension: 0.35,
                pointRadius: 4,
                pointBackgroundColor: '#d4af37',
                borderWidth: 2.5,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: '#cbd5e1' } },
              tooltip: {
                ...commonTooltip,
                callbacks: {
                  label: (ctx) => `${ctx.dataset.label}: ${formatINR(Number(ctx.raw || 0))}`,
                },
              },
            },
            scales: {
              x: {
                ticks: { color: '#94a3b8' },
                grid: { color: 'rgba(255, 255, 255, 0.08)' },
              },
              y: {
                ticks: {
                  color: '#94a3b8',
                  callback: (val) => formatCompactINR(Number(val)),
                },
                grid: { color: 'rgba(255, 255, 255, 0.08)' },
              },
            },
          },
        })
      );
    }

    // 2. Most Booked Series (Doughnut)
    if (this.seriesCanvas?.nativeElement) {
      const seriesCounts: Record<string, number> = {
        'M Series': 0,
        'X Series (SUV)': 0,
        'i-Series (Electric)': 0,
        'Sedan / Others': 0,
      };
      for (const b of bookings) {
        const car = this.findCar(b.carId, b.carName);
        seriesCounts[this.classifySeries(b.carName, car)] += 1;
      }

      this.charts.push(
        new Chart(this.seriesCanvas.nativeElement, {
          type: 'doughnut',
          data: {
            labels: Object.keys(seriesCounts),
            datasets: [
              {
                data: Object.values(seriesCounts),
                backgroundColor: ['#e31837', '#00d2ff', '#0066ff', '#64748b'],
                borderColor: '#0e131e',
                borderWidth: 3,
                hoverOffset: 8,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: '#cbd5e1', padding: 14, boxWidth: 12 },
              },
              tooltip: {
                ...commonTooltip,
                callbacks: {
                  label: (ctx) => `${ctx.label}: ${ctx.raw} booking(s)`,
                },
              },
            },
          },
        })
      );
    }

    // 3. Petrol vs Electric / Hybrid Demand (Horizontal Bar)
    if (this.fuelCanvas?.nativeElement) {
      const fuelCounts: Record<string, number> = {
        Petrol: 0,
        Electric: 0,
        Hybrid: 0,
        Diesel: 0,
      };
      for (const b of bookings) {
        const car = this.findCar(b.carId, b.carName);
        fuelCounts[this.classifyFuel(b.carName, car)] += 1;
      }
      for (const td of testDrives) {
        const car = this.findCar(td.carId, td.carName);
        fuelCounts[this.classifyFuel(td.carName, car)] += 1;
      }

      this.charts.push(
        new Chart(this.fuelCanvas.nativeElement, {
          type: 'bar',
          data: {
            labels: Object.keys(fuelCounts),
            datasets: [
              {
                label: 'Bookings + Test Drives',
                data: Object.values(fuelCounts),
                backgroundColor: [
                  'rgba(148, 163, 184, 0.72)',
                  'rgba(0, 210, 255, 0.78)',
                  'rgba(52, 211, 153, 0.78)',
                  'rgba(212, 175, 55, 0.78)',
                ],
                borderColor: ['#94a3b8', '#00d2ff', '#34d399', '#d4af37'],
                borderWidth: 1,
                borderRadius: 6,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                ...commonTooltip,
                callbacks: {
                  label: (ctx) => `${ctx.raw} total requests`,
                },
              },
            },
            scales: {
              x: {
                beginAtZero: true,
                ticks: { color: '#94a3b8', precision: 0 },
                grid: { color: 'rgba(255, 255, 255, 0.08)' },
              },
              y: {
                ticks: { color: '#f8fafc' },
                grid: { color: 'rgba(255, 255, 255, 0.04)' },
              },
            },
          },
        })
      );
    }
  }
}
