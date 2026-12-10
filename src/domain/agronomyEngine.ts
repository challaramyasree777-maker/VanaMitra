import { CropKnowledgeEntry, LandParcel, LanguageCode, TrafficLight } from './types';
import { TranslatorFn, formatINR } from './calculators';

const DEFAULT_AGRONOMY_STRINGS: Record<string, string> = {
  'agronomy.reason.seasonFit': 'Fits the {{season}} growing window.',
  'agronomy.improve.seasonWait': 'Wait for {{seasons}} season instead of {{season}}.',
  'agronomy.reason.soilMatch': 'Matches parcel soil ({{soil}}).',
  'agronomy.improve.soilDiffers': 'Soil ({{soil}}) differs from ideal ({{ideal}}); consider organic compost and lab test.',
  'agronomy.reason.lowWater': 'Low water demand suits rainfed or limited-borewell parcels.',
  'agronomy.improve.addProtectiveIrrigation': 'Add supplemental protective irrigation or farm pond before sowing.',
  'agronomy.reason.mediumWater': 'Water availability matches moderate crop requirement.',
  'agronomy.reason.highWater': 'Assured irrigation supports high-water crop.',
  'agronomy.improve.upgradeDrip': 'Upgrade to drip irrigation to prevent moisture stress.',
  'agronomy.improve.rainfedHighWater': 'Rainfed parcel cannot reliably sustain high-water demand crops without assured irrigation.',
  'agronomy.improve.tempOutside': 'Temperature ({{avgTemp}}°C) is outside optimal {{minTemp}}–{{maxTemp}}°C range.',
  'agronomy.reason.withinBudget': 'Within working-capital budget.',
  'agronomy.improve.aboveBudget': 'Estimated minimum cost is {{cost}}/acre (above current budget).',
  'agronomy.dataLimitations': '{{source}} ({{verification}}). Indicative ranges only; actual yield depends on seed quality, weather, and management.',
  'agronomy.verdict.suitable': 'Suitable',
  'agronomy.verdict.withImprovements': 'Suitable with improvements',
  'agronomy.verdict.notRecommended': 'Not recommended for current parcel conditions',
  'agronomy.altUse.intercropping.title': 'Intercropping (Millet + Pulse)',
  'agronomy.altUse.intercropping.why': 'Spreads rainfall and market risk while fixing soil nitrogen naturally.',
  'agronomy.altUse.intercropping.next': 'Compare Ragi + Tur 8:2 row ratio in the Cost & Profit tool.',
  'agronomy.altUse.horticulture.title': 'Dryland Horticulture / Agroforestry',
  'agronomy.altUse.horticulture.why': 'Low recurring labour and water tolerance for interior or rainfed plots (mango, sapota, tamarind).',
  'agronomy.altUse.horticulture.next': 'Run Remote Land Audit or list under Landowner Opportunities for plantation partners.',
  'agronomy.altUse.lease.title': 'Managed Lease / Land Partnership',
  'agronomy.altUse.lease.why': 'If water or working capital is constrained, verified agri-enterprises or experienced local farmers may co-invest in drip irrigation.',
  'agronomy.altUse.lease.next': 'Switch parcel visibility to Confidential or Public to invite proposals.',
  'irrigation.source.iot': 'IoT sensor reading: {{pct}}% volumetric moisture.',
  'irrigation.source.user': 'User-reported field feel: {{feel}}.',
  'irrigation.source.none': 'No soil moisture sensor connected; field moisture is NOT measured. Check 10 cm soil depth by hand before irrigating.',
  'irrigation.delayRain.headline': 'Delay irrigation for {{crop}}',
  'irrigation.delayRain.reason': 'Open-Meteo forecast shows {{rain}} mm rain over the next 3 days. Saving irrigation avoids waterlogging and fertiliser runoff.',
  'irrigation.delaySensor.headline': 'Soil moisture adequate — hold irrigation',
  'irrigation.delaySensor.reason': 'Measured moisture ({{pct}}%) is sufficient for {{stage}} stage.',
  'irrigation.delayWet.headline': 'Hold irrigation (soil feels wet)',
  'irrigation.delayWet.reason': 'Avoid over-watering {{crop}} during {{stage}} stage.',
  'irrigation.drip.headline': 'Scheduled drip cycle for {{crop}} ({{stage}})',
  'irrigation.drip.reason': 'Low rainfall forecast ({{rain}} mm / 3d). Short targeted drip application conserves water during {{stage}}.',
  'irrigation.checkSoil.headline': 'Inspect topsoil before irrigating {{crop}}',
  'irrigation.checkSoil.reason': 'Low 3-day rain forecast ({{rain}} mm). Verify soil dryness at root zone before running pump.',
  'irrigation.irrigateToday.headline': 'Irrigate {{crop}} ({{stage}} stage)',
  'irrigation.irrigateToday.reason': 'Soil is dry and 3-day rain forecast is low ({{rain}} mm). Prefer morning or evening irrigation to reduce evaporation.',
};

function interpolateTemplate(tpl: string, params?: Record<string, string | number>): string {
  if (!params) return tpl;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params[k] ?? ''));
}

const defaultT: TranslatorFn = (key, params) => {
  const tpl = DEFAULT_AGRONOMY_STRINGS[key] || key;
  return interpolateTemplate(tpl, params);
};

export interface CropSuitabilityResult {
  crop: CropKnowledgeEntry;
  score: number;
  trafficLight: TrafficLight;
  reasons: string[];
  requiredImprovements: string[];
  mainRisks: string[];
  indicativeCostPerAcre: [number, number];
  indicativeYieldPerAcre: [number, number];
  indicativeRevenuePerAcre: [number, number];
  indicativeProfitPerAcre: [number, number];
  dataLimitations: string;
}

export interface TwoWayFeasibilityResult {
  targetResult: CropSuitabilityResult;
  viable: boolean;
  verdictKey: 'suitable' | 'withImprovements' | 'notRecommended';
  verdictLabel: string;
  alternatives: CropSuitabilityResult[];
  alternateLandUses: Array<{
    title: string;
    whyItFits: string;
    nextStep: string;
  }>;
}

export interface AgronomyLocalizationContext {
  t?: TranslatorFn;
  lang?: LanguageCode;
  formatCost?: (amount: number) => string;
}

function getWaterLevel(parcel: LandParcel): 'low' | 'medium' | 'high' {
  if (parcel.waterSource === 'canal' || parcel.waterSource === 'borewell') {
    return parcel.irrigationType === 'drip' || parcel.irrigationType === 'sprinkler' ? 'high' : 'medium';
  }
  if (parcel.waterSource === 'open_well' || parcel.waterSource === 'pond' || parcel.waterSource === 'drip_shared') {
    return 'medium';
  }
  return 'low';
}

export function scoreCropSuitability(
  parcel: LandParcel,
  crop: CropKnowledgeEntry,
  season: 'Kharif' | 'Rabi' | 'Summer' | 'Perennial',
  budgetPerAcreInr: number,
  expectedRainMm = 60,
  avgTempC = 28,
  ctx: AgronomyLocalizationContext = {}
): CropSuitabilityResult {
  const t = ctx.t || defaultT;
  const lang = ctx.lang || 'en';
  const formatCost = ctx.formatCost || formatINR;
  const locKey = (prefix: string, code: string) => {
    const val = t(`${prefix}.${code}`);
    return val === `${prefix}.${code}` ? code : val;
  };

  let score = 50;
  const reasons: string[] = [];
  const requiredImprovements: string[] = [];

  const seasonLabel = locKey('enum.season', season);
  const cropSeasonLabels = crop.seasons.map((s) => locKey('enum.season', s)).join(' / ');

  if (crop.seasons.includes(season) || crop.seasons.includes('Perennial')) {
    score += 18;
    reasons.push(t('agronomy.reason.seasonFit', { season: seasonLabel }));
  } else {
    score -= 24;
    requiredImprovements.push(
      t('agronomy.improve.seasonWait', { seasons: cropSeasonLabels, season: seasonLabel })
    );
  }

  const normSoil = parcel.soilType.toLowerCase();
  const parcelSoilLabel = locKey('enum.soilType', parcel.soilType);
  const idealSoilsLabel = crop.suitableSoils.map((s) => locKey('enum.soilType', s)).join(', ');
  const soilMatches = crop.suitableSoils.some(
    (s) => normSoil.includes(s.toLowerCase()) || s.toLowerCase().includes(normSoil)
  );
  if (soilMatches) {
    score += 15;
    reasons.push(t('agronomy.reason.soilMatch', { soil: parcelSoilLabel }));
  } else {
    score -= 10;
    requiredImprovements.push(
      t('agronomy.improve.soilDiffers', { soil: parcelSoilLabel, ideal: idealSoilsLabel })
    );
  }

  const waterLevel = getWaterLevel(parcel);
  if (crop.waterNeed === 'low') {
    score += 12;
    reasons.push(t('agronomy.reason.lowWater'));
  } else if (crop.waterNeed === 'medium') {
    if (waterLevel === 'low' && expectedRainMm < 50) {
      score -= 16;
      requiredImprovements.push(t('agronomy.improve.addProtectiveIrrigation'));
    } else {
      score += 8;
      reasons.push(t('agronomy.reason.mediumWater'));
    }
  } else if (crop.waterNeed === 'high') {
    if (waterLevel === 'high') {
      score += 10;
      reasons.push(t('agronomy.reason.highWater'));
    } else if (waterLevel === 'medium') {
      score -= 8;
      requiredImprovements.push(t('agronomy.improve.upgradeDrip'));
    } else {
      score -= 32;
      requiredImprovements.push(t('agronomy.improve.rainfedHighWater'));
    }
  }

  if (avgTempC >= crop.minTempC && avgTempC <= crop.maxTempC) {
    score += 5;
  } else {
    score -= 12;
    requiredImprovements.push(
      t('agronomy.improve.tempOutside', {
        avgTemp: Math.round(avgTempC),
        minTemp: crop.minTempC,
        maxTemp: crop.maxTempC,
      })
    );
  }

  const minCost = crop.indicativeCostPerAcreInr[0];
  if (budgetPerAcreInr >= crop.indicativeCostPerAcreInr[1]) {
    score += 5;
    reasons.push(t('agronomy.reason.withinBudget'));
  } else if (budgetPerAcreInr < minCost) {
    score -= 14;
    requiredImprovements.push(t('agronomy.improve.aboveBudget', { cost: formatCost(minCost) }));
  }

  const clamped = Math.max(5, Math.min(96, Math.round(score)));
  const trafficLight: TrafficLight = clamped >= 70 ? 'green' : clamped >= 45 ? 'amber' : 'red';

  const revLow = Math.round(crop.indicativeYieldQuintalPerAcre[0] * crop.indicativePricePerQuintalInr[0]);
  const revHigh = Math.round(crop.indicativeYieldQuintalPerAcre[1] * crop.indicativePricePerQuintalInr[1]);
  const profitLow = revLow - crop.indicativeCostPerAcreInr[1];
  const profitHigh = revHigh - crop.indicativeCostPerAcreInr[0];

  const localizedRisks =
    crop.mainRisksLocalized?.[lang] || crop.mainRisksLocalized?.en || crop.mainRisks;

  const localizedSource =
    crop.sourceLocalized?.[lang] || crop.sourceLocalized?.en || crop.source;

  const verificationTierKey =
    crop.trustTier || crop.verificationStatus;

  const verificationLabel = locKey('enum.verificationStatus', verificationTierKey);

  return {
    crop,
    score: clamped,
    trafficLight,
    reasons,
    requiredImprovements,
    mainRisks: localizedRisks,
    indicativeCostPerAcre: crop.indicativeCostPerAcreInr,
    indicativeYieldPerAcre: crop.indicativeYieldQuintalPerAcre,
    indicativeRevenuePerAcre: [revLow, revHigh],
    indicativeProfitPerAcre: [profitLow, profitHigh],
    dataLimitations: t('agronomy.dataLimitations', {
      source: localizedSource,
      verification: verificationLabel,
    }),
  };
}

export function evaluateTwoWayFeasibility(
  parcel: LandParcel,
  targetCrop: CropKnowledgeEntry,
  allCrops: CropKnowledgeEntry[],
  season: 'Kharif' | 'Rabi' | 'Summer' | 'Perennial',
  budgetPerAcreInr: number,
  expectedRainMm = 60,
  avgTempC = 28,
  ctx: AgronomyLocalizationContext = {}
): TwoWayFeasibilityResult {
  const t = ctx.t || defaultT;
  const targetResult = scoreCropSuitability(
    parcel,
    targetCrop,
    season,
    budgetPerAcreInr,
    expectedRainMm,
    avgTempC,
    ctx
  );
  const viable = targetResult.score >= 45;

  const verdictKey: TwoWayFeasibilityResult['verdictKey'] =
    targetResult.score >= 70
      ? 'suitable'
      : targetResult.score >= 45
        ? 'withImprovements'
        : 'notRecommended';

  const verdictLabel = t(`agronomy.verdict.${verdictKey}`);

  const alternatives = allCrops
    .filter((c) => c.id !== targetCrop.id && c.active)
    .map((c) => scoreCropSuitability(parcel, c, season, budgetPerAcreInr, expectedRainMm, avgTempC, ctx))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const alternateLandUses = [
    {
      title: t('agronomy.altUse.intercropping.title'),
      whyItFits: t('agronomy.altUse.intercropping.why'),
      nextStep: t('agronomy.altUse.intercropping.next'),
    },
    {
      title: t('agronomy.altUse.horticulture.title'),
      whyItFits: t('agronomy.altUse.horticulture.why'),
      nextStep: t('agronomy.altUse.horticulture.next'),
    },
    {
      title: t('agronomy.altUse.lease.title'),
      whyItFits: t('agronomy.altUse.lease.why'),
      nextStep: t('agronomy.altUse.lease.next'),
    },
  ];

  return {
    targetResult,
    viable,
    verdictKey,
    verdictLabel,
    alternatives,
    alternateLandUses,
  };
}

export interface IrrigationAdvice {
  action: 'irrigate_today' | 'delay_rain_expected' | 'light_irrigation' | 'no_sensor_check_soil';
  headline: string;
  reason: string;
  moistureSourceNote: string;
  nextCheckDays: number;
}

export function generateIrrigationSchedule(
  cropName: string,
  growthStage: 'germination' | 'vegetative' | 'flowering' | 'maturity',
  next3DaysRainMm: number,
  irrigationType: LandParcel['irrigationType'],
  userObservedSoilMoisture?: 'dry' | 'moist' | 'wet' | null,
  measuredMoisturePct?: number | null,
  t: TranslatorFn = defaultT
): IrrigationAdvice {
  const stageLabel =
    t(`enum.growthStage.${growthStage}`) === `enum.growthStage.${growthStage}`
      ? growthStage
      : t(`enum.growthStage.${growthStage}`);
  const feelLabel = userObservedSoilMoisture
    ? t(`enum.soilFeel.${userObservedSoilMoisture}`) === `enum.soilFeel.${userObservedSoilMoisture}`
      ? userObservedSoilMoisture
      : t(`enum.soilFeel.${userObservedSoilMoisture}`)
    : '';

  const moistureSourceNote =
    typeof measuredMoisturePct === 'number'
      ? t('irrigation.source.user', { feel: `${measuredMoisturePct}%` })
      : userObservedSoilMoisture
        ? t('irrigation.source.user', { feel: feelLabel })
        : t('irrigation.source.none');

  if (next3DaysRainMm >= 18) {
    return {
      action: 'delay_rain_expected',
      headline: t('irrigation.delayRain.headline', { crop: cropName }),
      reason: t('irrigation.delayRain.reason', { rain: Math.round(next3DaysRainMm) }),
      moistureSourceNote,
      nextCheckDays: 3,
    };
  }

  if (typeof measuredMoisturePct === 'number' && measuredMoisturePct >= 38) {
    return {
      action: 'delay_rain_expected',
      headline: t('irrigation.delayWet.headline'),
      reason: t('irrigation.delayWet.reason', { crop: cropName, stage: stageLabel }),
      moistureSourceNote,
      nextCheckDays: 2,
    };
  }

  if (userObservedSoilMoisture === 'wet') {
    return {
      action: 'delay_rain_expected',
      headline: t('irrigation.delayWet.headline'),
      reason: t('irrigation.delayWet.reason', { crop: cropName, stage: stageLabel }),
      moistureSourceNote,
      nextCheckDays: 2,
    };
  }

  if (irrigationType === 'drip') {
    return {
      action: 'light_irrigation',
      headline: t('irrigation.drip.headline', { crop: cropName, stage: stageLabel }),
      reason: t('irrigation.drip.reason', { rain: Math.round(next3DaysRainMm), stage: stageLabel }),
      moistureSourceNote,
      nextCheckDays: 2,
    };
  }

  if (!userObservedSoilMoisture && typeof measuredMoisturePct !== 'number') {
    return {
      action: 'no_sensor_check_soil',
      headline: t('irrigation.checkSoil.headline', { crop: cropName }),
      reason: t('irrigation.checkSoil.reason', { rain: Math.round(next3DaysRainMm) }),
      moistureSourceNote,
      nextCheckDays: 1,
    };
  }

  return {
    action: 'irrigate_today',
    headline: t('irrigation.irrigateToday.headline', { crop: cropName, stage: stageLabel }),
    reason: t('irrigation.irrigateToday.reason', { rain: Math.round(next3DaysRainMm) }),
    moistureSourceNote,
    nextCheckDays: 4,
  };
}
