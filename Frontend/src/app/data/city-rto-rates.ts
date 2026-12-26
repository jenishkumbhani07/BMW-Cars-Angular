export interface CityRtoConfig {
  id: string;
  city: string;
  state: string;
  petrolPct: number;
  dieselPct: number;
  hybridPct: number;
  evPct: number;
  fixedCharges: number;
  mcdParking: number;
  insuranceBasePct: number;
}

export const CITY_RTO_CONFIGS: CityRtoConfig[] = [
  {
    id: 'gujarat',
    city: 'Surat / Ahmedabad',
    state: 'Gujarat',
    petrolPct: 6,
    dieselPct: 6,
    hybridPct: 6,
    evPct: 0,
    fixedCharges: 2300,
    mcdParking: 0,
    insuranceBasePct: 3,
  },
  {
    id: 'maharashtra',
    city: 'Mumbai / Pune',
    state: 'Maharashtra',
    petrolPct: 13,
    dieselPct: 15,
    hybridPct: 13,
    evPct: 0,
    fixedCharges: 2500,
    mcdParking: 0,
    insuranceBasePct: 3,
  },
  {
    id: 'delhi',
    city: 'New Delhi',
    state: 'Delhi',
    petrolPct: 10,
    dieselPct: 12.5,
    hybridPct: 10,
    evPct: 0,
    fixedCharges: 2500,
    mcdParking: 4000,
    insuranceBasePct: 3,
  },
  {
    id: 'karnataka',
    city: 'Bengaluru',
    state: 'Karnataka',
    petrolPct: 18,
    dieselPct: 18,
    hybridPct: 18,
    evPct: 5,
    fixedCharges: 2500,
    mcdParking: 0,
    insuranceBasePct: 3,
  },
  {
    id: 'telangana',
    city: 'Hyderabad',
    state: 'Telangana',
    petrolPct: 14,
    dieselPct: 14,
    hybridPct: 14,
    evPct: 0,
    fixedCharges: 2500,
    mcdParking: 0,
    insuranceBasePct: 3,
  },
  {
    id: 'tamilnadu',
    city: 'Chennai',
    state: 'Tamil Nadu',
    petrolPct: 15,
    dieselPct: 15,
    hybridPct: 15,
    evPct: 0,
    fixedCharges: 2500,
    mcdParking: 0,
    insuranceBasePct: 3,
  },
];

export type DetectedFuelKey = 'EV' | 'Diesel' | 'Hybrid' | 'Petrol';

export function detectFuelCategory(fuelType?: string, category?: string): DetectedFuelKey {
  const f = String(fuelType || '').toLowerCase();
  const c = String(category || '').toLowerCase();
  if (f.includes('electric') || f === 'ev' || c.includes('electric')) return 'EV';
  if (f.includes('hybrid') || c.includes('hybrid')) return 'Hybrid';
  if (f.includes('diesel')) return 'Diesel';
  return 'Petrol';
}

export function getRtoRatePct(cfg: CityRtoConfig, fuel: DetectedFuelKey): number {
  switch (fuel) {
    case 'EV':
      return cfg.evPct;
    case 'Diesel':
      return cfg.dieselPct;
    case 'Hybrid':
      return cfg.hybridPct;
    default:
      return cfg.petrolPct;
  }
}

export interface OnRoadBreakdown {
  exShowroom: number;
  fuelKey: DetectedFuelKey;
  rtoPct: number;
  rtoAmount: number;
  fixedCharges: number;
  mcdParking: number;
  insurancePct: number;
  insuranceAmount: number;
  tcsAmount: number;
  totalOnRoad: number;
  exPct: number;
  rtoSharePct: number;
  insSharePct: number;
  tcsSharePct: number;
}

export function calculateOnRoad(
  exShowroom: number,
  cfg: CityRtoConfig,
  fuelType?: string,
  category?: string,
  zeroDep = false
): OnRoadBreakdown {
  const base = Math.max(0, Number(exShowroom) || 0);
  const fuelKey = detectFuelCategory(fuelType, category);
  const rtoPct = getRtoRatePct(cfg, fuelKey);
  const rtoAmount = Math.round((base * rtoPct) / 100);
  const insurancePct = cfg.insuranceBasePct + (zeroDep ? 0.5 : 0);
  const insuranceAmount = Math.round((base * insurancePct) / 100);
  const tcsAmount = base > 1000000 ? Math.round(base * 0.01) : 0;
  const fixedCharges = cfg.fixedCharges;
  const mcdParking = cfg.mcdParking;
  const totalOnRoad = base + rtoAmount + fixedCharges + mcdParking + insuranceAmount + tcsAmount;

  const denom = totalOnRoad > 0 ? totalOnRoad : 1;
  const exPct = Math.round((base / denom) * 1000) / 10;
  const rtoSharePct = Math.round(((rtoAmount + fixedCharges + mcdParking) / denom) * 1000) / 10;
  const insSharePct = Math.round((insuranceAmount / denom) * 1000) / 10;
  const tcsSharePct = Math.max(0, Math.round((100 - exPct - rtoSharePct - insSharePct) * 10) / 10);

  return {
    exShowroom: base,
    fuelKey,
    rtoPct,
    rtoAmount,
    fixedCharges,
    mcdParking,
    insurancePct,
    insuranceAmount,
    tcsAmount,
    totalOnRoad,
    exPct,
    rtoSharePct,
    insSharePct,
    tcsSharePct,
  };
}
