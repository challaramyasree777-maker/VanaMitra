import fs from 'node:fs';
import path from 'node:path';
import { DEMO_MANDI_PRICES, DEMO_PARCELS, DEMO_SATELLITE_OBSERVATIONS } from '../../src/domain/seedData';
import { MandiPriceSnapshot, SatelliteObservation } from '../../src/domain/types';
import { listCollectionDocs, persistCollectionDoc } from './sharedStore';

export type DataFreshnessStatus = 'LIVE' | 'CACHED' | 'SAMPLE' | 'AI_ESTIMATE' | 'UNAVAILABLE';

export interface DataSourceHealth {
  id: string;
  nameKey: string;
  name: string;
  status: 'live' | 'cached' | 'sample_fallback' | 'not_connected' | 'error';
  freshnessBadge: DataFreshnessStatus;
  lastSuccessfulUpdate: string | null;
  lastObservationDate: string | null;
  qualityNoteKey: string;
  qualityNotes: string;
  errorState?: string;
}

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

const sourceStatusMap = new Map<string, DataSourceHealth>([
  [
    'data_gov_mandi',
    {
      id: 'data_gov_mandi',
      nameKey: 'sources.dataGovMandi.name',
      name: 'data.gov.in Agmarknet Mandi Prices',
      status: process.env.DATA_GOV_IN_API_KEY ? 'cached' : 'sample_fallback',
      freshnessBadge: process.env.DATA_GOV_IN_API_KEY ? 'CACHED' : 'SAMPLE',
      lastSuccessfulUpdate: null,
      lastObservationDate: todayIsoDate(),
      qualityNoteKey: process.env.DATA_GOV_IN_API_KEY
        ? 'sources.dataGovMandi.noteLive'
        : 'sources.dataGovMandi.noteDemo',
      qualityNotes: process.env.DATA_GOV_IN_API_KEY
        ? 'API key configured; fetches live Agmarknet daily records.'
        : 'DATA_GOV_IN_API_KEY not set; serving clearly labelled SAMPLE data.',
    },
  ],
  [
    'open_meteo',
    {
      id: 'open_meteo',
      nameKey: 'sources.openMeteo.name',
      name: 'Open-Meteo 48h & 7-Day Forecast',
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: null,
      lastObservationDate: todayIsoDate(),
      qualityNoteKey: 'sources.openMeteo.note',
      qualityNotes: 'Free hourly (48h) and daily (7d) rainfall, temperature, wind, and humidity.',
    },
  ],
  [
    'soilgrids',
    {
      id: 'soilgrids',
      nameKey: 'sources.soilgrids.name',
      name: 'ISRIC SoilGrids v2.0 (250 m)',
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: null,
      lastObservationDate: '2025-01-01',
      qualityNoteKey: 'sources.soilgrids.note',
      qualityNotes: 'Regional 250 m soil property estimate — not a replacement for field lab testing.',
    },
  ],
  [
    'osm_overpass',
    {
      id: 'osm_overpass',
      nameKey: 'sources.osmOverpass.name',
      name: 'OpenStreetMap Overpass Facilities',
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: null,
      lastObservationDate: todayIsoDate(),
      qualityNoteKey: 'sources.osmOverpass.note',
      qualityNotes: 'Queries nearby roads, waterways, towns, markets, and cold storage with caching.',
    },
  ],
  [
    'copernicus_sentinel2',
    {
      id: 'copernicus_sentinel2',
      nameKey: 'sources.sentinel2.name',
      name: 'Copernicus Sentinel-2 L2A',
      status:
        process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET
          ? 'live'
          : 'not_connected',
      freshnessBadge:
        process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET
          ? 'LIVE'
          : 'UNAVAILABLE',
      lastSuccessfulUpdate: null,
      lastObservationDate: null,
      qualityNoteKey:
        process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET
          ? 'sources.sentinel2.noteLive'
          : 'sources.sentinel2.noteDemo',
      qualityNotes:
        process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET
          ? 'Sentinel-2 L2A 10 m cloud-masked NDVI Statistical API connected.'
          : 'Copernicus credentials not set; Sentinel-2 satellite data unavailable for real accounts.',
    },
  ],
]);

export function listDataSourceHealth(): DataSourceHealth[] {
  return Array.from(sourceStatusMap.values());
}

const mandiCache = new Map<string, { fetchedAt: number; records: MandiPriceSnapshot[] }>();

export async function fetchMandiPrices(state = 'Karnataka', commodity?: string) {
  const cacheKey = `${state}:${commodity || 'all'}`;
  const cached = mandiCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 60 * 6) {
    const staleThresholdMs = 1000 * 60 * 60 * 72;
    const isStale = Date.now() - cached.fetchedAt > staleThresholdMs;
    return {
      records: cached.records,
      sourceMode: 'cached' as const,
      freshnessStatus: 'CACHED' as const,
      isStale,
      lastUpdated: new Date(cached.fetchedAt).toISOString(),
      sourceName: 'Agmarknet (data.gov.in cache)',
      sourceLabelKey: 'sources.mandi.cachedLabel',
    };
  }

  const apiKey = process.env.DATA_GOV_IN_API_KEY;
  if (apiKey && apiKey.trim()) {
    try {
      const url = new URL('https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070');
      url.searchParams.set('api-key', apiKey.trim());
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '30');
      url.searchParams.set('filters[state]', state);
      if (commodity) url.searchParams.set('filters[commodity]', commodity);

      const resp = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'VanaMitra/1.0 (https://vanamitra.app)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(11000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          records?: Array<{
            state: string;
            district: string;
            market: string;
            commodity: string;
            variety: string;
            arrival_date: string;
            min_price: string;
            max_price: string;
            modal_price: string;
          }>;
        };
        if (Array.isArray(json.records) && json.records.length > 0) {
          const nowIso = new Date().toISOString();
          const mapped: MandiPriceSnapshot[] = json.records.map((r, i) => ({
            id: `live_mandi_${i}_${r.market}`,
            state: r.state || state,
            district: r.district || '',
            market: r.market || '',
            commodity: r.commodity || '',
            variety: r.variety || 'FAQ',
            arrivalDate: r.arrival_date || nowIso.slice(0, 10),
            minPrice: Number(r.min_price) || 0,
            maxPrice: Number(r.max_price) || 0,
            modalPrice: Number(r.modal_price) || 0,
            source: 'Agmarknet (data.gov.in)',
            fetchedAt: nowIso,
            isDemo: false,
          }));
          mandiCache.set(cacheKey, { fetchedAt: Date.now(), records: mapped });
          void persistCollectionDoc('marketPriceSnapshots', `mandi_${cacheKey}`, {
            state,
            commodity: commodity || 'all',
            fetchedAt: nowIso,
            status: 'published',
            records: mapped.slice(0, 20),
          });
          sourceStatusMap.set('data_gov_mandi', {
            id: 'data_gov_mandi',
            nameKey: 'sources.dataGovMandi.name',
            name: 'data.gov.in Agmarknet Mandi Prices',
            status: 'live',
            freshnessBadge: 'LIVE',
            lastSuccessfulUpdate: nowIso,
            lastObservationDate: mapped[0]?.arrivalDate || nowIso.slice(0, 10),
            qualityNoteKey: 'sources.dataGovMandi.noteLive',
            qualityNotes: 'Live Agmarknet snapshot synced and cached for 6 hours.',
          });
          return {
            records: mapped,
            sourceMode: 'live' as const,
            freshnessStatus: 'LIVE' as const,
            isStale: false,
            lastUpdated: nowIso,
            sourceName: 'Agmarknet (data.gov.in)',
            sourceLabelKey: 'sources.mandi.liveLabel',
          };
        }
        throw new Error('data.gov.in returned 0 records');
      } else {
        throw new Error(`data.gov.in HTTP ${resp.status}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sourceStatusMap.set('data_gov_mandi', {
        ...sourceStatusMap.get('data_gov_mandi')!,
        status: cached ? 'cached' : 'sample_fallback',
        freshnessBadge: cached ? 'CACHED' : 'SAMPLE',
        errorState: msg,
      });
    }
  }

  // Ladder: LIVE -> CACHED (in-memory or Firestore) -> SAMPLE
  if (cached) {
    return {
      records: cached.records,
      sourceMode: 'cached' as const,
      freshnessStatus: 'CACHED' as const,
      isStale: Date.now() - cached.fetchedAt > 1000 * 60 * 60 * 72,
      lastUpdated: new Date(cached.fetchedAt).toISOString(),
      sourceName: 'Agmarknet (last cached fetch)',
      sourceLabelKey: 'sources.mandi.cachedLabel',
    };
  }

  try {
    const stored = await listCollectionDocs<{
      state?: string;
      commodity?: string;
      fetchedAt?: string;
      records?: MandiPriceSnapshot[];
    }>('marketPriceSnapshots', 25);
    const match = (stored || []).find(
      (doc) =>
        Array.isArray(doc.records) &&
        doc.records.length > 0 &&
        (doc.state || '').toLowerCase() === state.toLowerCase() &&
        (!commodity || (doc.commodity || '').toLowerCase() === commodity.toLowerCase())
    );
    if (match?.records?.length) {
      const fetchedMs = match.fetchedAt ? Date.parse(match.fetchedAt) : Date.now();
      mandiCache.set(cacheKey, { fetchedAt: Number.isFinite(fetchedMs) ? fetchedMs : Date.now(), records: match.records });
      return {
        records: match.records,
        sourceMode: 'cached' as const,
        freshnessStatus: 'CACHED' as const,
        isStale: Date.now() - fetchedMs > 1000 * 60 * 60 * 72,
        lastUpdated: match.fetchedAt || new Date().toISOString(),
        sourceName: 'Agmarknet (Firestore cached snapshot)',
        sourceLabelKey: 'sources.mandi.cachedLabel',
      };
    }
  } catch {
    // fall through to SAMPLE
  }

  try {
    const snapPath = path.join(process.cwd(), 'data', 'curated', 'mandi_snapshot.json');
    if (fs.existsSync(snapPath)) {
      const parsed = JSON.parse(fs.readFileSync(snapPath, 'utf8')) as {
        fetchedAt?: string;
        records?: MandiPriceSnapshot[];
      };
      const allSnap = Array.isArray(parsed.records) ? parsed.records : [];
      const filtered = allSnap.filter(
        (m) =>
          (m.state || '').toLowerCase() === state.toLowerCase() &&
          (!commodity || (m.commodity || '').toLowerCase().includes(commodity.toLowerCase()))
      );
      if (filtered.length > 0) {
        const snapIso = parsed.fetchedAt || filtered[0]?.fetchedAt || new Date().toISOString();
        const snapMs = Date.parse(snapIso);
        return {
          records: filtered,
          sourceMode: 'cached' as const,
          freshnessStatus: 'CACHED' as const,
          isStale: Number.isFinite(snapMs) ? Date.now() - snapMs > 1000 * 60 * 60 * 72 : false,
          lastUpdated: snapIso,
          sourceName: 'Agmarknet (data.gov.in snapshot)',
          sourceLabelKey: 'sources.mandi.cachedLabel',
        };
      }
    }
  } catch {
    // fall through to SAMPLE
  }

  const sampleFiltered = DEMO_MANDI_PRICES.filter((m) =>
    commodity ? m.commodity.toLowerCase().includes(commodity.toLowerCase()) : true
  );
  const sampleDate = sampleFiltered[0]?.fetchedAt || new Date().toISOString();
  return {
    records: sampleFiltered,
    sourceMode: 'sample_data' as const,
    freshnessStatus: 'SAMPLE' as const,
    isStale: true,
    lastUpdated: sampleDate,
    sourceName: 'Built-in sample reference',
    sourceLabelKey: 'sources.mandi.demoLabel',
  };
}

export async function syncMandiPricesToStore(states = ['Karnataka', 'Maharashtra', 'Telangana']) {
  let fetchedCount = 0;
  for (const st of states) {
    const res = await fetchMandiPrices(st);
    fetchedCount += res.records.length;
  }
  return { statesSynced: states.length, totalRecords: fetchedCount, syncedAt: new Date().toISOString() };
}

const weatherCache = new Map<string, { fetchedAt: number; payload: Record<string, unknown> }>();

export async function fetchParcelWeather(lat: number, lng: number) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 30) {
    return cached.payload;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&hourly=temperature_2m,precipitation,precipitation_probability,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=7`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      elevation?: number;
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        wind_speed_10m: number;
        precipitation: number;
      };
      hourly?: {
        time: string[];
        temperature_2m: number[];
        precipitation: number[];
        precipitation_probability: number[];
        relative_humidity_2m: number[];
        wind_speed_10m: number[];
      };
      daily?: {
        time: string[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_sum: number[];
        precipitation_probability_max: number[];
      };
    };

    const nowIso = new Date().toISOString();
    const daily = (data.daily?.time || []).map((date, idx) => ({
      date,
      tempMaxC: data.daily?.temperature_2m_max?.[idx] ?? 30,
      tempMinC: data.daily?.temperature_2m_min?.[idx] ?? 19,
      rainMm: data.daily?.precipitation_sum?.[idx] ?? 0,
      rainProbPct: data.daily?.precipitation_probability_max?.[idx] ?? 0,
    }));

    const hourly = (data.hourly?.time || []).slice(0, 48).map((time, idx) => ({
      time,
      tempC: data.hourly?.temperature_2m?.[idx] ?? 26,
      rainMm: data.hourly?.precipitation?.[idx] ?? 0,
      rainProbPct: data.hourly?.precipitation_probability?.[idx] ?? 0,
      humidityPct: data.hourly?.relative_humidity_2m?.[idx] ?? 60,
      windKmh: data.hourly?.wind_speed_10m?.[idx] ?? 8,
    }));

    const next3DaysRainMm = daily.slice(0, 3).reduce((acc, d) => acc + d.rainMm, 0);
    const heavyRainAlert = daily.slice(0, 3).some((d) => d.rainMm >= 35 || d.rainProbPct >= 80);
    const heatWaveAlert = daily.slice(0, 3).some((d) => d.tempMaxC >= 38);

    const payload = {
      sourceKey: 'sources.weather.live',
      sourceName: 'Open-Meteo Forecast API',
      freshnessStatus: 'LIVE' as const,
      isDemo: false,
      fetchedAt: nowIso,
      elevationMeters: data.elevation ?? null,
      current: {
        tempC: data.current?.temperature_2m ?? 27,
        humidityPct: data.current?.relative_humidity_2m ?? 60,
        windKmh: data.current?.wind_speed_10m ?? 9,
        rainMm: data.current?.precipitation ?? 0,
      },
      next3DaysRainMm: Math.round(next3DaysRainMm * 10) / 10,
      heatWaveAlert,
      heavyRainAlert,
      hourly48h: hourly,
      daily,
    };

    weatherCache.set(key, { fetchedAt: Date.now(), payload });
    sourceStatusMap.set('open_meteo', {
      ...sourceStatusMap.get('open_meteo')!,
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: nowIso,
      lastObservationDate: nowIso.slice(0, 10),
    });
    return payload;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    sourceStatusMap.set('open_meteo', {
      ...sourceStatusMap.get('open_meteo')!,
      status: cached ? 'cached' : 'error',
      freshnessBadge: cached ? 'CACHED' : 'UNAVAILABLE',
      errorState: msg,
    });
    if (cached) {
      return {
        ...cached.payload,
        freshnessStatus: 'CACHED',
      };
    }
    const nowIso = new Date().toISOString();
    // G1 Weather ladder: LIVE -> CACHED -> UNAVAILABLE (never SAMPLE)
    return {
      sourceKey: 'sources.weather.unavailable',
      sourceName: 'Open-Meteo Forecast API',
      freshnessStatus: 'UNAVAILABLE' as const,
      isDemo: false,
      fetchedAt: nowIso,
      elevationMeters: null,
      current: null,
      next3DaysRainMm: null,
      heatWaveAlert: false,
      heavyRainAlert: false,
      hourly48h: [],
      daily: [],
      unavailableReason: msg,
    };
  }
}

const soilGridsCache = new Map<string, { fetchedAt: number; payload: Record<string, unknown> }>();

async function queryIsricSoilGrids(lat: number, lng: number) {
  const tryPoint = async (pLat: number, pLng: number) => {
    const url = `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${pLng.toFixed(4)}&lat=${pLat.toFixed(4)}&property=sand&property=silt&property=clay&property=phh2o&property=soc&property=nitrogen&depth=0-30cm&value=mean`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!resp.ok) throw new Error(`SoilGrids HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      properties?: {
        layers?: Array<{ name: string; depths?: Array<{ values?: { mean?: number } }> }>;
      };
    };
    const layers = data.properties?.layers || [];
    const pick = (name: string) => layers.find((l) => l.name === name)?.depths?.[0]?.values?.mean;
    const sand = pick('sand');
    const silt = pick('silt');
    const clay = pick('clay');
    const phRaw = pick('phh2o');
    const socRaw = pick('soc');
    const nRaw = pick('nitrogen');
    if (sand === undefined && phRaw === undefined) return null;
    return {
      sandPct: sand !== undefined ? Math.round(sand / 10) : undefined,
      siltPct: silt !== undefined ? Math.round(silt / 10) : undefined,
      clayPct: clay !== undefined ? Math.round(clay / 10) : undefined,
      ph: phRaw !== undefined ? Math.round((phRaw / 10) * 10) / 10 : undefined,
      organicCarbonGkg: socRaw !== undefined ? Math.round((socRaw / 10) * 10) / 10 : undefined,
      nitrogenCgkg: nRaw,
    };
  };

  const primary = await tryPoint(lat, lng);
  if (primary) return primary;
  // Some rounded/urban coordinates sit on a masked SoilGrids pixel; probe ~500 m nearby once
  const nearby = await tryPoint(lat + 0.005, lng + 0.005);
  if (nearby) return nearby;
  throw new Error('SoilGrids empty');
}

export async function fetchSoilGridsEstimate(lat: number, lng: number) {
  const cacheKey = `${lat.toFixed(2)}:${lng.toFixed(2)}`;
  const cached = soilGridsCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 60 * 12) {
    return {
      ...cached.payload,
      freshnessStatus: 'CACHED' as const,
    };
  }

  const [sgRes, omSoilRes] = await Promise.allSettled([
    queryIsricSoilGrids(lat, lng),
    (async () => {
      const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=soil_temperature_0cm,soil_moisture_0_to_1cm,soil_moisture_3_to_9cm`;
      const resp = await fetch(omUrl, { signal: AbortSignal.timeout(6000) });
      if (!resp.ok) throw new Error(`Open-Meteo Soil HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        current?: {
          soil_temperature_0cm?: number;
          soil_moisture_0_to_1cm?: number;
          soil_moisture_3_to_9cm?: number;
        };
      };
      return {
        soilTempC: json.current?.soil_temperature_0cm,
        soilMoisture0to1cm: json.current?.soil_moisture_0_to_1cm,
        soilMoisture3to9cm: json.current?.soil_moisture_3_to_9cm,
      };
    })(),
  ]);

  const sg = sgRes.status === 'fulfilled' ? sgRes.value : null;
  const om = omSoilRes.status === 'fulfilled' ? omSoilRes.value : null;

  if (sg || om) {
    const nowIso = new Date().toISOString();
    sourceStatusMap.set('soilgrids', {
      ...sourceStatusMap.get('soilgrids')!,
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: nowIso,
    });
    const payload = {
      available: true,
      freshnessStatus: 'LIVE' as const,
      sourceName: sg && om
        ? 'ISRIC SoilGrids v2.0 (250 m) + Open-Meteo Soil'
        : sg
          ? 'ISRIC SoilGrids v2.0 (250 m)'
          : 'Open-Meteo Live Soil Telemetry (9 km)',
      sourceKey: 'sources.soilgrids.estimateLabel',
      resolution: sg ? '250 m' : '9 km',
      observedAt: nowIso.slice(0, 10),
      ...(sg || {}),
      ...(om || {}),
    };
    soilGridsCache.set(cacheKey, { fetchedAt: Date.now(), payload });
    return payload;
  }

  if (cached) {
    return {
      ...cached.payload,
      freshnessStatus: 'CACHED' as const,
    };
  }

  return {
    available: false,
    freshnessStatus: 'UNAVAILABLE' as const,
    sourceName: 'ISRIC SoilGrids v2.0 (250 m)',
    sourceKey: 'sources.soilgrids.estimateLabel',
    resolution: '250 m',
    observedAt: 'unavailable',
    unavailableReasonCode: 'SOILGRIDS_UNAVAILABLE',
  };
}

export async function reverseGeocodeIndia(lat: number, lng: number) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&zoom=14&addressdetails=1`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'VanaMitra/1.0 (https://vanamitra.app)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) throw new Error(`Nominatim HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      display_name?: string;
      address?: {
        state?: string;
        state_district?: string;
        county?: string;
        city?: string;
        town?: string;
        village?: string;
        suburb?: string;
        hamlet?: string;
      };
    };
    const addr = data.address || {};
    const state = addr.state || '';
    const district = (addr.state_district || addr.county || addr.city || '').replace(/\s+District$/i, '').trim();
    const taluk = (addr.county || addr.town || '').replace(/\s+Taluk$/i, '').trim();
    const village = addr.village || addr.hamlet || addr.suburb || addr.town || addr.city || '';
    return {
      ok: true,
      lat,
      lng,
      state,
      district,
      taluk,
      village,
      displayName: data.display_name || `${village}, ${district}, ${state}`,
      source: 'OpenStreetMap Nominatim',
    };
  } catch {
    return {
      ok: false,
      lat,
      lng,
      state: '',
      district: '',
      taluk: '',
      village: '',
      displayName: '',
      source: 'OpenStreetMap Nominatim',
    };
  }
}

export async function fetchNearbyFacilitiesOverpass(lat: number, lng: number) {
  try {
    const query = `[out:json][timeout:7];(node["amenity"~"marketplace|fuel"](around:18000,${lat},${lng});way["building"="warehouse"](around:18000,${lat},${lng});node["power"~"substation|plant"](around:18000,${lat},${lng});node["shop"~"agrarian|farm"](around:18000,${lat},${lng});node["place"~"town|village"](around:12000,${lat},${lng});way["highway"~"primary|secondary|trunk"](around:8000,${lat},${lng}););out center 15;`;
    const endpoints = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ];
    let json: {
      elements?: Array<{ type: string; tags?: Record<string, string>; lat?: number; lon?: number; center?: { lat: number; lon: number } }>;
    } | null = null;
    for (const ep of endpoints) {
      try {
        const resp = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(6500),
        });
        if (resp.ok) {
          json = (await resp.json()) as typeof json;
          break;
        }
      } catch {
        // try next mirror
      }
    }
    if (!json) throw new Error('Overpass mirrors unavailable');
    const items = (json.elements || []).slice(0, 10).map((el) => {
      const eLat = el.lat ?? el.center?.lat ?? lat;
      const eLng = el.lon ?? el.center?.lon ?? lng;
      const dKm = Math.round(Math.hypot((eLat - lat) * 111, (eLng - lng) * 105) * 10) / 10;
      const typeCode =
        el.tags?.amenity ||
        el.tags?.building ||
        el.tags?.power ||
        el.tags?.shop ||
        el.tags?.place ||
        (el.tags?.highway ? 'highway' : 'facility');
      return {
        typeCode,
        name: el.tags?.name || el.tags?.ref || typeCode,
        distanceKm: dKm,
        lat: eLat,
        lng: eLng,
        sourceKey: 'sources.osmOverpass.live',
      };
    });
    return { available: true, freshnessStatus: 'LIVE' as const, facilities: items };
  } catch {
    // Fallback to OpenStreetMap Photon reverse-nearby if Overpass mirrors are rate-limited
    try {
      const photonUrl = `https://photon.komoot.io/reverse?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&limit=6`;
      const pResp = await fetch(photonUrl, { signal: AbortSignal.timeout(5000) });
      if (pResp.ok) {
        const pJson = (await pResp.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: { name?: string; osm_value?: string; city?: string; town?: string; village?: string };
          }>;
        };
        const pItems = (pJson.features || [])
          .filter((f) => f.properties?.name || f.properties?.town || f.properties?.city || f.properties?.village)
          .slice(0, 6)
          .map((f) => {
            const eLng = f.geometry?.coordinates?.[0] ?? lng;
            const eLat = f.geometry?.coordinates?.[1] ?? lat;
            const dKm = Math.round(Math.hypot((eLat - lat) * 111, (eLng - lng) * 105) * 10) / 10;
            const typeCode = f.properties?.osm_value || 'place';
            return {
              typeCode,
              name: f.properties?.name || f.properties?.town || f.properties?.city || f.properties?.village || typeCode,
              distanceKm: dKm,
              lat: eLat,
              lng: eLng,
              sourceKey: 'sources.osmOverpass.live',
            };
          });
        if (pItems.length > 0) {
          return { available: true, freshnessStatus: 'LIVE' as const, facilities: pItems };
        }
      }
    } catch {
      // fall through to UNAVAILABLE
    }
    return {
      available: false,
      freshnessStatus: 'UNAVAILABLE' as const,
      unavailableReasonCode: 'OVERPASS_UNAVAILABLE',
      facilities: [],
    };
  }
}

let copernicusTokenCache: { token: string; expiresAt: number } | null = null;
const ndviCache = new Map<string, { fetchedAt: number; observation: SatelliteObservation & { statusNoteCode?: string; freshnessStatus?: DataFreshnessStatus } }>();

async function getCopernicusAccessToken(clientId: string, clientSecret: string): Promise<string> {
  if (copernicusTokenCache && Date.now() < copernicusTokenCache.expiresAt - 60_000) {
    return copernicusTokenCache.token;
  }
  const params = new URLSearchParams();
  params.set('grant_type', 'client_credentials');
  params.set('client_id', clientId);
  params.set('client_secret', clientSecret);

  const resp = await fetch('https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Copernicus OAuth HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Copernicus OAuth missing access_token');
  copernicusTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 600) * 1000,
  };
  return data.access_token;
}

const NDVI_STATISTICAL_EVALSCRIPT = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "SCL", "dataMask"] }],
    output: [
      { id: "ndvi", bands: 1 },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function evaluatePixel(samples) {
  let ndvi = (samples.B08 - samples.B04) / (samples.B08 + samples.B04 + 1e-6);
  // Mask out clouds, cloud shadows, cirrus, snow/ice, saturated/no-data pixels using Scene Classification (SCL)
  let validPixel = samples.dataMask === 1 && (samples.SCL === 4 || samples.SCL === 5 || samples.SCL === 6 || samples.SCL === 7);
  return {
    ndvi: [ndvi],
    dataMask: [validPixel ? 1 : 0]
  };
}`;

export async function fetchSentinelNdviObservation(
  parcelId: string,
  lat?: number,
  lng?: number
): Promise<SatelliteObservation & { statusNoteCode?: string; freshnessStatus?: DataFreshnessStatus }> {
  const clientId = (process.env.COPERNICUS_CLIENT_ID || '').trim();
  const clientSecret = (process.env.COPERNICUS_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret) {
    // G1 Guard (c): Never show SAMPLE or illustration Sentinel charts to real accounts.
    // Sample charts exist only in the isolated client Demo sandbox.
    return {
      id: `sat_${parcelId}`,
      parcelId,
      ownerId: 'owner',
      provider: 'Copernicus Sentinel-2 L2A',
      observedAt: '',
      resolutionMeters: 10,
      cloudCoverPct: null,
      ndviMean: null,
      ndviSeries: [],
      confidence: 'unavailable',
      statusNote: 'Satellite data not available (Copernicus credentials not configured).',
      statusNoteCode: 'SENTINEL_NOT_CONNECTED',
      freshnessStatus: 'UNAVAILABLE',
      isDemo: false,
    };
  }

  const knownParcel = DEMO_PARCELS.find((p) => p.id === parcelId);
  const resolvedLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : knownParcel?.approxLat;
  const resolvedLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : knownParcel?.approxLng;

  if (typeof resolvedLat !== 'number' || typeof resolvedLng !== 'number') {
    return {
      id: `sat_${parcelId}`,
      parcelId,
      ownerId: 'owner',
      provider: 'Copernicus Sentinel-2 L2A',
      observedAt: todayIsoDate(),
      resolutionMeters: 10,
      cloudCoverPct: null,
      ndviMean: null,
      ndviSeries: [],
      confidence: 'unavailable',
      statusNote: 'Parcel coordinates required for Sentinel-2 NDVI query.',
      statusNoteCode: 'SENTINEL_COORDS_REQUIRED',
      freshnessStatus: 'UNAVAILABLE',
      isDemo: false,
    };
  }

  const cacheKey = `${parcelId}:${resolvedLat.toFixed(3)},${resolvedLng.toFixed(3)}`;
  const cached = ndviCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 1000 * 60 * 60 * 6) {
    return { ...cached.observation, freshnessStatus: 'CACHED' };
  }

  try {
    const token = await getCopernicusAccessToken(clientId, clientSecret);
    const toDate = new Date();
    const fromDate = new Date(toDate.getTime() - 45 * 86_400_000);
    const dLat = 0.0025; // ~275m bbox around field centroid
    const dLng = 0.0025;

    const body = {
      input: {
        bounds: {
          bbox: [resolvedLng - dLng, resolvedLat - dLat, resolvedLng + dLng, resolvedLat + dLat],
        },
        data: [
          {
            type: 'sentinel-2-l2a',
            dataFilter: {
              mosaickingOrder: 'leastCC',
              maxCloudCoverage: 45,
            },
          },
        ],
      },
      aggregation: {
        timeRange: {
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
        aggregationInterval: {
          of: 'P5D',
        },
        evalscript: NDVI_STATISTICAL_EVALSCRIPT,
        resx: 10,
        resy: 10,
      },
    };

    const resp = await fetch('https://sh.dataspace.copernicus.eu/api/v1/statistics', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });

    if (!resp.ok) {
      throw new Error(`Copernicus Statistical API HTTP ${resp.status}`);
    }

    const statsJson = (await resp.json()) as {
      data?: Array<{
        interval?: { from?: string; to?: string };
        outputs?: {
          ndvi?: {
            bands?: {
              B0?: {
                stats?: {
                  mean?: number | null;
                  min?: number | null;
                  max?: number | null;
                  sampleCount?: number;
                  noDataCount?: number;
                };
              };
            };
          };
        };
      }>;
    };

    const series: Array<{ date: string; ndvi: number; cloudPct: number }> = [];
    for (const bucket of statsJson.data || []) {
      const stats = bucket.outputs?.ndvi?.bands?.B0?.stats;
      const totalSamples = stats?.sampleCount || 0;
      const noData = stats?.noDataCount || 0;
      const cloudPct = totalSamples > 0 ? Math.round((noData / totalSamples) * 100) : 100;
      if (typeof stats?.mean === 'number' && Number.isFinite(stats.mean) && cloudPct < 65) {
        series.push({
          date: (bucket.interval?.from || todayIsoDate()).slice(0, 10),
          ndvi: Math.round(stats.mean * 1000) / 1000,
          cloudPct,
        });
      }
    }

    const latest = series[series.length - 1];
    const nowIso = new Date().toISOString();

    sourceStatusMap.set('copernicus_sentinel2', {
      ...sourceStatusMap.get('copernicus_sentinel2')!,
      status: 'live',
      freshnessBadge: 'LIVE',
      lastSuccessfulUpdate: nowIso,
      lastObservationDate: latest?.date || todayIsoDate(),
      errorState: undefined,
    });

    if (!latest) {
      return {
        id: `sat_${parcelId}`,
        parcelId,
        ownerId: knownParcel?.ownerId || 'owner',
        provider: 'Copernicus Sentinel-2 L2A',
        observedAt: todayIsoDate(),
        resolutionMeters: 10,
        cloudCoverPct: 80,
        ndviMean: null,
        ndviSeries: [],
        confidence: 'unavailable',
        statusNote: 'No cloud-free Sentinel-2 L2A scene in the last 45 days for this parcel.',
        statusNoteCode: 'SENTINEL_NO_CLOUD_FREE_SCENE',
        freshnessStatus: 'UNAVAILABLE',
        isDemo: false,
      };
    }

    const obs: SatelliteObservation & { statusNoteCode?: string; freshnessStatus?: DataFreshnessStatus } = {
      id: `sat_${parcelId}`,
      parcelId,
      ownerId: knownParcel?.ownerId || 'owner',
      provider: 'Copernicus Sentinel-2 L2A',
      observedAt: latest.date,
      resolutionMeters: 10,
      cloudCoverPct: latest.cloudPct,
      ndviMean: latest.ndvi,
      ndviSeries: series,
      confidence: latest.cloudPct < 15 ? 'high' : latest.cloudPct < 40 ? 'medium' : 'low',
      statusNote: `10 m Sentinel-2 L2A greenness index (cloud masked: ${latest.cloudPct}% masked).`,
      statusNoteCode: 'SENTINEL_LIVE_OK',
      freshnessStatus: 'LIVE',
      isDemo: false,
    };

    ndviCache.set(cacheKey, { fetchedAt: Date.now(), observation: obs });
    return obs;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    sourceStatusMap.set('copernicus_sentinel2', {
      ...sourceStatusMap.get('copernicus_sentinel2')!,
      status: cached ? 'cached' : 'error',
      freshnessBadge: cached ? 'CACHED' : 'UNAVAILABLE',
      errorState: msg,
    });
    if (cached) {
      return { ...cached.observation, freshnessStatus: 'CACHED' };
    }
    return {
      id: `sat_${parcelId}`,
      parcelId,
      ownerId: 'owner',
      provider: 'Copernicus Sentinel-2 L2A',
      observedAt: todayIsoDate(),
      resolutionMeters: 10,
      cloudCoverPct: null,
      ndviMean: null,
      ndviSeries: [],
      confidence: 'unavailable',
      statusNote: `Sentinel-2 fetch unavailable (${msg.slice(0, 120)}).`,
      statusNoteCode: 'SENTINEL_FETCH_FAILED',
      freshnessStatus: 'UNAVAILABLE',
      isDemo: false,
    };
  }
}

export async function runDataHealthCheckJob(): Promise<{
  sources: DataSourceHealth[];
  degradedCount: number;
  checkedAt: string;
}> {
  await Promise.allSettled([
    fetchParcelWeather(12.5218, 76.8951),
    fetchSoilGridsEstimate(12.5218, 76.8951),
    fetchMandiPrices('Karnataka'),
  ]);
  const sources = listDataSourceHealth();
  const degradedCount = sources.filter(
    (s) => s.status === 'error' || s.status === 'sample_fallback' || s.status === 'not_connected'
  ).length;
  return {
    sources,
    degradedCount,
    checkedAt: new Date().toISOString(),
  };
}
