import { AreaUnit, CostBreakdownInput, CostProfitSummary } from './types';

export type TranslatorFn = (key: string, params?: Record<string, string | number>) => string;

const DEFAULT_CALC_STRINGS: Record<string, string> = {
  'calc.categories.seeds': 'Seeds',
  'calc.categories.fertilisers': 'Fertilisers',
  'calc.categories.soilPrep': 'Soil Prep',
  'calc.categories.labour': 'Labour',
  'calc.categories.irrigation': 'Irrigation',
  'calc.categories.electricityFuel': 'Electricity / Fuel',
  'calc.categories.pestManagement': 'Pest Management',
  'calc.categories.equipmentRental': 'Equipment Rental',
  'calc.categories.transport': 'Transport',
  'calc.categories.packaging': 'Packaging',
  'calc.categories.storage': 'Storage',
  'calc.categories.other': 'Other',
  'calc.disclaimer':
    'Indicative planning calculation based on your inputs and regional baselines. Yield and market prices are never guaranteed.',
  'calc.priceSpreadExplanation':
    'Price spread is the gross difference between the company-published procurement rate and the nearest mandi modal price. It is NOT company profit: transport, grading, moisture loss, processing, storage, and mandi/tax fees affect actual margins.',
};

const defaultT: TranslatorFn = (key) => DEFAULT_CALC_STRINGS[key] || key;

const ACRES_PER_UNIT: Record<AreaUnit, number> = {
  acre: 1,
  gunta: 1 / 40, // 1 acre = 40 guntas
  hectare: 2.47105381,
  cent: 1 / 100,
};

export function convertArea(value: number, fromUnit: AreaUnit, toUnit: AreaUnit): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Area value must be a non-negative finite number');
  }
  const acres = value * ACRES_PER_UNIT[fromUnit];
  const converted = acres / ACRES_PER_UNIT[toUnit];
  return Math.round(converted * 1000) / 1000;
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString();
  if (absStr.length <= 3) return `${sign}₹${absStr}`;
  const lastThree = absStr.slice(-3);
  const rest = absStr.slice(0, -3);
  const formattedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}₹${formattedRest},${lastThree}`;
}

export function calculateCostAndProfit(
  input: CostBreakdownInput,
  t: TranslatorFn = defaultT
): CostProfitSummary {
  const area = Math.max(0.1, input.areaAcres);
  const categories = [
    { key: 'seeds', label: t('calc.categories.seeds'), amountInr: Math.max(0, input.seedsInr) },
    { key: 'fertilisers', label: t('calc.categories.fertilisers'), amountInr: Math.max(0, input.fertilisersInr) },
    { key: 'soilPrep', label: t('calc.categories.soilPrep'), amountInr: Math.max(0, input.soilPrepInr) },
    { key: 'labour', label: t('calc.categories.labour'), amountInr: Math.max(0, input.labourInr) },
    { key: 'irrigation', label: t('calc.categories.irrigation'), amountInr: Math.max(0, input.irrigationInr) },
    { key: 'electricityFuel', label: t('calc.categories.electricityFuel'), amountInr: Math.max(0, input.electricityFuelInr) },
    { key: 'pestManagement', label: t('calc.categories.pestManagement'), amountInr: Math.max(0, input.pestManagementInr) },
    { key: 'equipmentRental', label: t('calc.categories.equipmentRental'), amountInr: Math.max(0, input.equipmentRentalInr) },
    { key: 'transport', label: t('calc.categories.transport'), amountInr: Math.max(0, input.transportInr) },
    { key: 'packaging', label: t('calc.categories.packaging'), amountInr: Math.max(0, input.packagingInr) },
    { key: 'storage', label: t('calc.categories.storage'), amountInr: Math.max(0, input.storageInr) },
    { key: 'other', label: t('calc.categories.other'), amountInr: Math.max(0, input.otherInr) },
  ];

  const baseTotalCost = categories.reduce((sum, c) => sum + c.amountInr, 0);
  const droughtSurcharge = input.rainFails ? Math.round(area * 1800) : 0;
  const totalCostInr = Math.round(baseTotalCost + droughtSurcharge);
  const costPerAcreInr = Math.round(totalCostInr / area);

  const yieldMultiplier = input.rainFails ? 0.65 : 1;
  const effectiveYieldPerAcre = Math.max(0.1, input.expectedYieldQuintalsPerAcre * yieldMultiplier);
  const effectiveYieldQuintals = Math.round(effectiveYieldPerAcre * area * 10) / 10;

  const breakEvenPricePerQuintalInr =
    effectiveYieldQuintals > 0 ? Math.round(totalCostInr / effectiveYieldQuintals) : 0;

  const breakEvenYieldQuintalsPerAcre =
    input.expectedPriceInr > 0
      ? Math.round((costPerAcreInr / input.expectedPriceInr) * 100) / 100
      : 0;

  const computeScenario = (price: number) => {
    const revenueInr = Math.round(effectiveYieldQuintals * Math.max(0, price));
    return {
      pricePerQuintal: price,
      revenueInr,
      profitInr: revenueInr - totalCostInr,
    };
  };

  return {
    areaAcres: area,
    totalCostInr,
    costPerAcreInr,
    effectiveYieldQuintals,
    breakEvenPricePerQuintalInr,
    breakEvenYieldQuintalsPerAcre,
    scenarios: {
      conservative: computeScenario(input.conservativePriceInr),
      expected: computeScenario(input.expectedPriceInr),
      optimistic: computeScenario(input.optimisticPriceInr),
    },
    categories,
    rainFailsApplied: Boolean(input.rainFails),
    disclaimer: t('calc.disclaimer'),
  };
}

export interface ProfitPercentilesResult {
  p10NetPerAcreInr: number;
  p50NetPerAcreInr: number;
  p90NetPerAcreInr: number;
  breakEvenPricePerQuintalInr: number;
  breakEvenYieldQuintalsPerAcre: number;
  riskBand: 'low' | 'medium' | 'high';
}

/**
 * Deterministic P10 / P50 / P90 net profit per acre & risk band.
 * P10 uses conservative price & 80% yield (weather downside),
 * P50 uses expected price & 100% yield,
 * P90 uses optimistic price & 110% yield.
 */
export function calculateProfitPercentiles(input: CostBreakdownInput): ProfitPercentilesResult {
  const base = calculateCostAndProfit(input);
  const rainDownside = calculateCostAndProfit({ ...input, rainFails: true });
  const area = Math.max(0.1, input.areaAcres || 1);

  const p10NetPerAcreInr = Math.round(rainDownside.scenarios.conservative.profitInr / area);
  const p50NetPerAcreInr = Math.round(base.scenarios.expected.profitInr / area);
  const p90NetPerAcreInr = Math.round((base.scenarios.optimistic.revenueInr * 1.1 - base.totalCostInr) / area);

  const riskBand: 'low' | 'medium' | 'high' =
    p10NetPerAcreInr < 0 ? 'high' : p10NetPerAcreInr < p50NetPerAcreInr * 0.35 ? 'medium' : 'low';

  return {
    p10NetPerAcreInr,
    p50NetPerAcreInr,
    p90NetPerAcreInr,
    breakEvenPricePerQuintalInr: base.breakEvenPricePerQuintalInr,
    breakEvenYieldQuintalsPerAcre: base.breakEvenYieldQuintalsPerAcre,
    riskBand,
  };
}

export function calculatePriceSpread(
  mandiModalPrice: number,
  companyProcurementRate?: number,
  selfReportedPrice?: number,
  t: TranslatorFn = defaultT
) {
  const spreadVsMandi =
    typeof companyProcurementRate === 'number'
      ? Math.round(companyProcurementRate - mandiModalPrice)
      : null;

  return {
    mandiModalPrice,
    companyProcurementRate: companyProcurementRate ?? null,
    selfReportedPrice: selfReportedPrice ?? null,
    priceSpreadInrPerQuintal: spreadVsMandi,
    explanation: t('calc.priceSpreadExplanation'),
  };
}

export function roundCoordinatesForPrivacy(lat: number, lng: number): { approxLat: number; approxLng: number } {
  // ~0.03 degrees ≈ 3.3 km grid rounding so exact parcel location stays private
  return {
    approxLat: Math.round(lat * 33) / 33,
    approxLng: Math.round(lng * 33) / 33,
  };
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export function encodeGeohash(lat: number, lng: number, precision = 6): string {
  let idx = 0;
  let bit = 0;
  let evenBit = true;
  let hash = '';
  let latMin = -90, latMax = 90;
  let lngMin = -180, lngMax = 180;

  while (hash.length < precision) {
    if (evenBit) {
      const lngMid = (lngMin + lngMax) / 2;
      if (lng >= lngMid) {
        idx = idx * 2 + 1;
        lngMin = lngMid;
      } else {
        idx = idx * 2;
        lngMax = lngMid;
      }
    } else {
      const latMid = (latMin + latMax) / 2;
      if (lat >= latMid) {
        idx = idx * 2 + 1;
        latMin = latMid;
      } else {
        idx = idx * 2;
        latMax = latMid;
      }
    }
    evenBit = !evenBit;
    if (++bit === 5) {
      hash += BASE32.charAt(idx);
      bit = 0;
      idx = 0;
    }
  }
  return hash;
}
