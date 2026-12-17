import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  CloudRain,
  Compass,
  ExternalLink,
  FilePlus2,
  Flag,
  HelpCircle,
  Landmark,
  LocateFixed,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Trash2,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslation } from 'react-i18next';
import { AreaUnit, CostBreakdownInput, LandParcel, SoilAnalysis } from '../../domain/types';
import {
  calculateCostAndProfit,
  calculatePriceSpread,
  calculateProfitPercentiles,
  convertArea,
  formatINR,
} from '../../domain/calculators';
import {
  evaluateTwoWayFeasibility,
  generateIrrigationSchedule,
  scoreCropSuitability,
} from '../../domain/agronomyEngine';
import {
  getCropDisplayPolicy,
  isWithinFreshnessWindow,
} from '../../domain/guardianEngine';
import { getEffectiveFarmerUid, getFirstRunChecklist } from '../../domain/modeState';
import { LGD_LOCATIONS } from '../../domain/seedData';
import { apiClient, compressImageUnder300KB } from '../../services/apiClient';
import { CameraCaptureButton, CapturedPhotoPayload } from '../common/CameraCaptureButton';
import { useApp } from '../../context/AppContext';
import { useRegisterAction } from '../../voice/VoiceContext';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import {
  Cultivation12StageGrid,
  SeedToProfitFlowSvg,
  SoilLayersSvg,
  TrafficLightStatus,
} from '../common/AgronomyVisuals';
import { LeafletParcelMap } from '../common/LeafletParcelMap';
import { TransparencyAppealSheet } from '../common/TransparencyAppealSheet';
import { Phase3Modules } from '../phase3/Phase3Modules';
import { DataBadge } from '../../shared/DataBadge';
import { Button, Card, Chip, EmptyState, Field, INPUT_CLASS, Sheet, Stat } from '../ui';

type FarmTool = 'soil' | 'health' | 'schemes' | 'phase3';

export const FarmerWorkspace: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    language,
    isOnline,
    lastDataUpdatedAt,
    lowDataMode,
    parsedRoute,
    currentPath,
    navigate,
    farmerOperatedParcels,
    farmerHasParcels,
    selectedParcelId,
    setSelectedParcelId,
    addParcel,
    leaseOutParcelToOwnerMode,
    markChecklistStepDone,
    soilAnalyses,
    saveSoilAnalysis,
    crops,
    schemes,
    mspTable,
    mandiPrices,
    mandiAlerts,
    addMandiAlert,
    removeMandiAlert,
    pushNotification,
    showToast,
    procurementRates,
    procurementRequests,
    produceListings,
    createProduceListing,
    buyerOffers,
    respondBuyerOffer,
    orders,
    advanceProduceOrder,
    activities,
    logFarmActivity,
    pendingSyncCount,
    syncOfflineDrafts,
    healthReports,
    saveHealthReport,
    expertTickets,
    createExpertTicket,
    submitContentReport,
    openAskMitra,
  } = useApp();

  const voice = useVoiceAssistant(language);
  const effectiveFarmerUid = getEffectiveFarmerUid(user);
  const activeSection =
    parsedRoute.section === 'farm' || parsedRoute.section === 'ledger'
      ? parsedRoute.section
      : 'home';

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(false);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        showToast(t('farmer.notificationsEnabled'));
        try {
          new Notification('VanaMitra', { body: t('farmer.notificationsEnabled') });
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!pushNotification || !mandiAlerts.length || !mandiPrices.length) return;
    for (const al of mandiAlerts) {
      const snap = mandiPrices.find((m) =>
        m.commodity.toLowerCase().includes(al.commodity.split(' ')[0].toLowerCase())
      );
      if (snap && snap.modalPrice >= al.targetPriceInr) {
        pushNotification({
          id: `mandi_alert_${al.id}_${snap.arrivalDate}`,
          title: `${snap.commodity}: ${formatINR(snap.modalPrice)}/qtl`,
          body: `${snap.market} reached your target of ${formatINR(al.targetPriceInr)}/qtl (${snap.arrivalDate}).`,
          category: 'system',
        });
      }
    }
  }, [mandiAlerts, mandiPrices, pushNotification]);

  const activeParcel = useMemo(
    () =>
      farmerOperatedParcels.find((p) => p.id === selectedParcelId) ||
      farmerOperatedParcels[0] ||
      null,
    [farmerOperatedParcels, selectedParcelId]
  );

  const [farmTool, setFarmTool] = useState<FarmTool>('soil');
  const [ledgerTab, setLedgerTab] = useState<'grow' | 'plan' | 'books'>('grow');
  const [whyTarget, setWhyTarget] = useState<{
    targetType: 'crop_knowledge' | 'expert_ticket' | 'produce_listing';
    targetId: string;
    targetLabel?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const toolParam = params.get('tool');
    const tabParam = params.get('tab');
    if (tabParam === 'grow' || tabParam === 'plan' || tabParam === 'books') {
      setLedgerTab(tabParam);
    }
    if (
      toolParam === 'soil' ||
      toolParam === 'health' ||
      toolParam === 'schemes' ||
      toolParam === 'phase3'
    ) {
      setFarmTool(toolParam);
    } else if (toolParam === 'crops' || toolParam === 'cost') {
      setLedgerTab('grow');
    } else if (toolParam === 'diary') {
      setLedgerTab('books');
    }
  }, [currentPath]);

  // Weather & Irrigation
  const [weather, setWeather] = useState<{
    source: string;
    fetchedAt?: string;
    current: { tempC: number; humidityPct: number; windKmh: number; rainMm: number };
    next3DaysRainMm: number;
    daily: Array<{ date: string; tempMaxC: number; tempMinC: number; rainMm: number }>;
  } | null>(null);
  const [observedMoisture, setObservedMoisture] = useState<'dry' | 'moist' | 'wet' | null>(null);
  const [growthStage, setGrowthStage] = useState<
    'germination' | 'vegetative' | 'flowering' | 'maturity'
  >('vegetative');

  const weatherLat = activeParcel?.approxLat ?? 12.5218;
  const weatherLng = activeParcel?.approxLng ?? 76.8951;

  useEffect(() => {
    let mounted = true;
    apiClient
      .fetchWeather(weatherLat, weatherLng)
      .then((w) => {
        if (mounted && w?.current?.tempC !== undefined) setWeather(w);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [weatherLat, weatherLng]);

  const irrigationAdvice = useMemo(() => {
    return generateIrrigationSchedule(
      activeParcel?.currentCrop || 'Crop',
      growthStage,
      weather?.next3DaysRainMm ?? 10,
      activeParcel?.irrigationType || 'rainfed',
      observedMoisture,
      null
    );
  }, [
    activeParcel?.currentCrop,
    activeParcel?.irrigationType,
    growthStage,
    observedMoisture,
    weather?.next3DaysRainMm,
  ]);

  // Add Parcel Form State
  const [showAddParcel, setShowAddParcel] = useState(false);
  const [newParcelName, setNewParcelName] = useState('');
  const [newState, setNewState] = useState(LGD_LOCATIONS[0].state);
  const [newDistrict, setNewDistrict] = useState(LGD_LOCATIONS[0].districts[0].name);
  const [newTaluk, setNewTaluk] = useState(LGD_LOCATIONS[0].districts[0].taluks[0].name);
  const [newVillage, setNewVillage] = useState(LGD_LOCATIONS[0].districts[0].taluks[0].villages[0]);
  const [areaInput, setAreaInput] = useState('40');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('gunta');
  const [newSoilType, setNewSoilType] = useState('Red Loam');
  const [newWater, setNewWater] = useState<LandParcel['waterSource']>('rainfed');
  const [newIrrigation, setNewIrrigation] = useState<LandParcel['irrigationType']>('rainfed');
  const [newCrop, setNewCrop] = useState('Finger Millet (Ragi)');
  const [newSurvey, setNewSurvey] = useState('');
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number }>({
    lat: 12.5218,
    lng: 76.8951,
  });
  const [parcelGpsBusy, setParcelGpsBusy] = useState(false);
  const [parcelGpsMsg, setParcelGpsMsg] = useState<string | null>(null);

  const handleUseParcelGps = () => {
    if (!navigator.geolocation) {
      setParcelGpsMsg(t('common.gps_unavailable'));
      return;
    }
    setParcelGpsBusy(true);
    setParcelGpsMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setPinCoords({ lat, lng });
        try {
          const geo = await apiClient.reverseGeocode(lat, lng);
          if (geo && geo.ok) {
            const matchedState = LGD_LOCATIONS.find(
              (s) => s.state.toLowerCase() === (geo.state || '').toLowerCase()
            );
            if (matchedState) {
              setNewState(matchedState.state);
              const matchedDist = matchedState.districts.find(
                (d) =>
                  d.name.toLowerCase() === (geo.district || '').toLowerCase() ||
                  (geo.district || '').toLowerCase().includes(d.name.toLowerCase())
              );
              setNewDistrict(matchedDist ? matchedDist.name : geo.district || matchedState.districts[0].name);
            } else if (geo.state) {
              setNewState(geo.state);
              if (geo.district) setNewDistrict(geo.district);
            }
            if (geo.taluk) setNewTaluk(geo.taluk);
            if (geo.village) setNewVillage(geo.village);
            setParcelGpsMsg(
              geo.displayName || `${geo.village || geo.taluk || geo.district}, ${geo.state}`
            );
          } else {
            setParcelGpsMsg(`${lat}, ${lng}`);
          }
        } catch {
          setParcelGpsMsg(`${lat}, ${lng}`);
        } finally {
          setParcelGpsBusy(false);
        }
      },
      () => {
        setParcelGpsBusy(false);
        setParcelGpsMsg(t('common.gps_permission_denied'));
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  // Lease out explainer sheet
  const [leaseSheetOpen, setLeaseSheetOpen] = useState(false);
  const [leasedAcresInput, setLeasedAcresInput] = useState('1');
  const [leaseBusy, setLeaseBusy] = useState(false);

  const stateObj = LGD_LOCATIONS.find((s) => s.state === newState) || LGD_LOCATIONS[0];
  const distObj = stateObj.districts.find((d) => d.name === newDistrict) || stateObj.districts[0];
  const talukObj = distObj.taluks.find((tk) => tk.name === newTaluk) || distObj.taluks[0];

  const computedAcres = useMemo(() => {
    const val = Number(areaInput);
    if (!Number.isFinite(val) || val < 0) return 0;
    return convertArea(val, areaUnit, 'acre');
  }, [areaInput, areaUnit]);

  // Soil Intelligence State
  const [soilBusy, setSoilBusy] = useState(false);
  const [soilStatusMsg, setSoilStatusMsg] = useState<string | null>(null);
  const [soilIsError, setSoilIsError] = useState(false);
  const [lastSoilPayload, setLastSoilPayload] = useState<{
    base64: string;
    mimeType: string;
    kb: number;
    mode: 'soil_photo' | 'shc_extract';
  } | null>(null);
  const [liveSoilGrids, setLiveSoilGrids] = useState<
    (SoilAnalysis['regionalDataset'] & { freshnessStatus?: 'LIVE' | 'CACHED' | 'UNAVAILABLE' }) | null
  >(null);
  const [soilGridsLoading, setSoilGridsLoading] = useState(false);
  const [soilGridsError, setSoilGridsError] = useState<string | null>(null);
  const [shcPh, setShcPh] = useState('6.5');
  const [shcN, setShcN] = useState('215');
  const [shcP, setShcP] = useState('24');
  const [shcK, setShcK] = useState('190');
  const [shcConfirmed, setShcConfirmed] = useState(false);
  const [soilNotes, setSoilNotes] = useState('');

  const parcelSoilHistory = useMemo(
    () => (activeParcel ? soilAnalyses.filter((s) => s.parcelId === activeParcel.id) : []),
    [activeParcel, soilAnalyses]
  );

  const loadIndependentSoilGrids = useCallback(async () => {
    if (!activeParcel) return;
    setSoilGridsLoading(true);
    setSoilGridsError(null);
    try {
      const gridsRes = await apiClient.fetchSoilGrids(activeParcel.approxLat, activeParcel.approxLng);
      if (gridsRes?.available) {
        setLiveSoilGrids(gridsRes);
      } else {
        setLiveSoilGrids(null);
        setSoilGridsError(
          t('errors.SOILGRIDS_FETCH_FAILED', { defaultValue: 'SoilGrids 250 m baseline unavailable right now.' })
        );
      }
    } catch {
      setSoilGridsError(
        t('errors.SOILGRIDS_FETCH_FAILED', { defaultValue: 'Could not fetch regional SoilGrids baseline.' })
      );
    } finally {
      setSoilGridsLoading(false);
    }
  }, [activeParcel, t]);

  useEffect(() => {
    if (farmTool === 'soil' && activeParcel) {
      void loadIndependentSoilGrids();
    }
  }, [farmTool, activeParcel, loadIndependentSoilGrids]);

  const processSoilPayload = async (
    base64: string,
    mimeType: string,
    kb: number,
    mode: 'soil_photo' | 'shc_extract'
  ) => {
    if (!activeParcel) return;
    setSoilBusy(true);
    setSoilStatusMsg(null);
    setSoilIsError(false);
    setLastSoilPayload({ base64, mimeType, kb, mode });
    try {
      const regionalSoilContext = {
        ph: liveSoilGrids?.ph,
        clayPct: liveSoilGrids?.clayPct,
        sandPct: liveSoilGrids?.sandPct,
        organicCarbonGkg: liveSoilGrids?.organicCarbonGkg,
        soilTempC: liveSoilGrids?.soilTempC,
        soilMoisture0to1cm: liveSoilGrids?.soilMoisture0to1cm,
        soilMoisture3to9cm: liveSoilGrids?.soilMoisture3to9cm,
        locationLabel: `${activeParcel.village}, ${activeParcel.district}, ${activeParcel.state}`,
      };

      const [gridsSettled, aiSettled] = await Promise.allSettled([
        liveSoilGrids
          ? Promise.resolve(liveSoilGrids)
          : apiClient.fetchSoilGrids(activeParcel.approxLat, activeParcel.approxLng),
        apiClient.analyzeSoilImage(
          base64,
          mimeType,
          mode,
          language,
          undefined,
          regionalSoilContext
        ),
      ]);

      const gridsRes =
        gridsSettled.status === 'fulfilled' && gridsSettled.value?.available
          ? gridsSettled.value
          : liveSoilGrids;
      if (gridsSettled.status === 'fulfilled' && gridsSettled.value?.available) {
        setLiveSoilGrids(gridsSettled.value);
      }

      if (aiSettled.status === 'rejected') {
        const errName = aiSettled.reason instanceof Error ? aiSettled.reason.name : '';
        setSoilIsError(true);
        setSoilStatusMsg(
          errName === 'TimeoutError' || errName === 'AbortError'
            ? t('errors.AI_UPSTREAM_FAILED', { defaultValue: 'AI service timed out. Please retry.' })
            : t('errors.AI_UPSTREAM_FAILED', { defaultValue: 'AI service temporarily unreachable; showing offline guidance.' })
        );
        return;
      }

      const aiRes = aiSettled.value;
      if (aiRes?.error || aiRes?.errorCode) {
        setSoilIsError(true);
        setSoilStatusMsg(
          aiRes.error ||
            (aiRes.errorCode === 'AUTH_REQUIRED_FOR_MODE'
              ? t('errors.AUTH_REQUIRED_FOR_MODE', { defaultValue: 'Please sign in to run live AI soil analysis.' })
              : t(`errors.${aiRes.errorCode}`, { defaultValue: `AI soil check failed (${aiRes.errorCode}).` }))
        );
        return;
      }

      const soilData = (aiRes?.parsed && typeof aiRes.parsed === 'object' ? aiRes.parsed : aiRes) as Record<string, unknown>;

      if (mode === 'soil_photo') {
        const detectedClass = typeof soilData.soilClass === 'string' ? soilData.soilClass.trim() : '';
        if (!detectedClass) {
          setSoilIsError(true);
          setSoilStatusMsg(t('errors.AI_UPSTREAM_FAILED', { defaultValue: 'Could not classify soil from this photo. Please try a clearer soil photo.' }));
          return;
        }
        const record: SoilAnalysis = {
          id: `soil_${Date.now()}`,
          parcelId: activeParcel.id,
          ownerId: effectiveFarmerUid || 'demo_farmer_landed',
          createdAt: new Date().toISOString(),
          visualObservation: {
            soilClass: detectedClass,
            texture: String(soilData.texture || 'Visual texture estimate'),
            moistureIndicator: String(soilData.moistureIndicator || 'Not measured'),
            cracking: String(soilData.cracking || 'None observed'),
            colour: String(soilData.colour || 'Natural soil tone'),
            organicMatterIndicator: String(soilData.organicMatterIndicator || 'Visual indicator only'),
            confidence: Number(soilData.confidence) || 0.7,
            plainExplanation:
              String(soilData.plainExplanation || `Compressed to ${kb} KB and inspected visually.`),
            limitations: Array.isArray(soilData.limitations)
              ? soilData.limitations.map(String)
              : [
                  'Visual soil photos never measure NPK or pH. Confirm with Soil Health Card.',
                ],
          },
          regionalDataset: gridsRes || undefined,
          userEnteredNotes: soilNotes || undefined,
          recommendation:
            String(
              soilData.plainExplanation ||
                'Combine organic compost with a Soil Health Card lab test before buying fertiliser.'
            ),
        };
        await saveSoilAnalysis(record);
        setSoilIsError(false);
        setSoilStatusMsg(`Saved AI visual check (${kb} KB)${gridsRes ? ' + SoilGrids 250 m & Open-Meteo telemetry' : ''}.`);
      } else if (mode === 'shc_extract') {
        if (soilData.ph) setShcPh(String(soilData.ph));
        if (soilData.nitrogenKgHa) setShcN(String(soilData.nitrogenKgHa));
        if (soilData.phosphorusKgHa) setShcP(String(soilData.phosphorusKgHa));
        if (soilData.potassiumKgHa) setShcK(String(soilData.potassiumKgHa));
        setSoilIsError(false);
        setSoilStatusMsg(
          'Extracted Soil Health Card values below — please verify and tick confirmation before saving.'
        );
      }
    } catch {
      setSoilIsError(true);
      setSoilStatusMsg('Soil upload failed. Try manual Soil Health Card entry below or retry.');
    } finally {
      setSoilBusy(false);
    }
  };

  const handleSoilPhotoUpload = async (
    file: File | undefined,
    mode: 'soil_photo' | 'shc_extract'
  ) => {
    if (!file || !activeParcel) return;
    const { base64, mimeType, kb } = await compressImageUnder300KB(file);
    await processSoilPayload(base64, mimeType, kb, mode);
  };

  const handleSoilCapturedPayload = async (
    payload: CapturedPhotoPayload,
    mode: 'soil_photo' | 'shc_extract'
  ) => {
    const kb = Math.max(1, Math.round((payload.base64.length * 0.75) / 1024));
    await processSoilPayload(payload.base64, payload.mimeType, kb, mode);
  };

  const handleSaveShcManual = async () => {
    if (!activeParcel || !shcConfirmed) return;
    let grids = null;
    try {
      grids = await apiClient.fetchSoilGrids(activeParcel.approxLat, activeParcel.approxLng);
    } catch {
      grids = null;
    }
    const record: SoilAnalysis = {
      id: `soil_${Date.now()}`,
      parcelId: activeParcel.id,
      ownerId: effectiveFarmerUid || 'demo_farmer_landed',
      createdAt: new Date().toISOString(),
      regionalDataset: grids || undefined,
      labOrShcValues: {
        labName: 'User Verified Soil Health Card',
        sampleDate: new Date().toISOString().slice(0, 10),
        confirmedByUser: true,
        ph: Number(shcPh) || undefined,
        nitrogenKgHa: Number(shcN) || undefined,
        phosphorusKgHa: Number(shcP) || undefined,
        potassiumKgHa: Number(shcK) || undefined,
      },
      userEnteredNotes: soilNotes || undefined,
      recommendation: t('farmer.shcRecDefault'),
    };
    await saveSoilAnalysis(record);
    setShcConfirmed(false);
  };

  const handleSaveSoilNotesOnly = async () => {
    if (!activeParcel || !soilNotes.trim()) return;
    const record: SoilAnalysis = {
      id: `soil_${Date.now()}`,
      parcelId: activeParcel.id,
      ownerId: effectiveFarmerUid || 'demo_farmer_landed',
      createdAt: new Date().toISOString(),
      userEnteredNotes: soilNotes.trim(),
      recommendation: t('farmer.soilRecDefault'),
    };
    await saveSoilAnalysis(record);
    setSoilNotes('');
  };

  // Crop Recommendation & Two-Way Feasibility
  const [season, setSeason] = useState<'Kharif' | 'Rabi' | 'Summer' | 'Perennial'>('Kharif');
  const [budgetPerAcre, setBudgetPerAcre] = useState(18000);
  const [targetCropId, setTargetCropId] = useState('ragi');

  const rankedCrops = useMemo(() => {
    if (!activeParcel) return [];
    return crops
      .filter((c) => c.active)
      .map((c) => scoreCropSuitability(activeParcel, c, season, budgetPerAcre))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }, [activeParcel, budgetPerAcre, crops, season]);

  const targetCropObj = useMemo(
    () => crops.find((c) => c.id === targetCropId) || crops[0],
    [crops, targetCropId]
  );

  const targetCropPolicy = useMemo(
    () => (targetCropObj ? getCropDisplayPolicy(targetCropObj) : null),
    [targetCropObj]
  );

  const feasibility = useMemo(() => {
    if (!activeParcel || !targetCropObj) return null;
    return evaluateTwoWayFeasibility(activeParcel, targetCropObj, crops, season, budgetPerAcre);
  }, [activeParcel, budgetPerAcre, crops, season, targetCropObj]);

  // Cost -> Profit Calculator State
  const [costInput, setCostInput] = useState<CostBreakdownInput>({
    areaAcres: activeParcel?.areaAcres || 2.5,
    seedsInr: 2200,
    fertilisersInr: 4500,
    soilPrepInr: 5500,
    labourInr: 8000,
    irrigationInr: 2500,
    electricityFuelInr: 1800,
    pestManagementInr: 2200,
    equipmentRentalInr: 3200,
    transportInr: 2000,
    packagingInr: 1000,
    storageInr: 800,
    otherInr: 500,
    expectedYieldQuintalsPerAcre: 10,
    conservativePriceInr: 3600,
    expectedPriceInr: 4100,
    optimisticPriceInr: 4450,
    rainFails: false,
  });

  useEffect(() => {
    if (activeParcel) {
      setCostInput((prev) => ({ ...prev, areaAcres: activeParcel.areaAcres }));
    }
  }, [activeParcel]);

  const [mandiUnit, setMandiUnit] = useState<'qtl' | 'kg'>('qtl');
  const [mandiState, setMandiState] = useState<string>(
    activeParcel?.state || user?.state || 'Karnataka'
  );
  const [mandiCommodityFilter, setMandiCommodityFilter] = useState<string>('');
  const [mandiRefreshing, setMandiRefreshing] = useState(false);
  const [customMandiRows, setCustomMandiRows] = useState<typeof mandiPrices | null>(null);
  const [nearbyMandis, setNearbyMandis] = useState<
    Array<{ id: string; name: string; type: string; lat: number; lng: number }>
  >([]);
  const [nearbyMandisLoading, setNearbyMandisLoading] = useState(false);

  const displayedMandiPrices = useMemo(() => {
    const base = customMandiRows ?? mandiPrices;
    const q = mandiCommodityFilter.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (m) =>
        m.commodity.toLowerCase().includes(q) ||
        m.market.toLowerCase().includes(q) ||
        m.district.toLowerCase().includes(q)
    );
  }, [customMandiRows, mandiPrices, mandiCommodityFilter]);

  const handleRefreshMandi = async (targetState = mandiState) => {
    setMandiRefreshing(true);
    try {
      const res = await apiClient.fetchMandiPrices(
        targetState,
        mandiCommodityFilter.trim() || undefined
      );
      if (Array.isArray(res?.items) && res.items.length > 0) {
        setCustomMandiRows(res.items);
      }
    } catch {
      // keep existing rows
    } finally {
      setMandiRefreshing(false);
    }
  };

  useEffect(() => {
    if (activeSection !== 'ledger' || !activeParcel) return;
    let cancelled = false;
    setNearbyMandisLoading(true);
    apiClient
      .fetchFacilities(activeParcel.approxLat, activeParcel.approxLng)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        const mandisOnly = list.filter(
          (f: { type?: string; name?: string }) =>
            /mandi|market|apmc/i.test(`${f.type || ''} ${f.name || ''}`)
        );
        setNearbyMandis((mandisOnly.length > 0 ? mandisOnly : list).slice(0, 6));
      })
      .catch(() => {
        if (!cancelled) setNearbyMandis([]);
      })
      .finally(() => {
        if (!cancelled) setNearbyMandisLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSection, activeParcel?.approxLat, activeParcel?.approxLng]);
  const profitSummary = useMemo(() => calculateCostAndProfit(costInput), [costInput]);
  const profitPercentiles = useMemo(() => calculateProfitPercentiles(costInput), [costInput]);
  const scenarioChartData = [
    {
      name: t('calc.conservative'),
      Revenue: profitSummary.scenarios.conservative.revenueInr,
      Profit: profitSummary.scenarios.conservative.profitInr,
    },
    {
      name: t('calc.expected'),
      Revenue: profitSummary.scenarios.expected.revenueInr,
      Profit: profitSummary.scenarios.expected.profitInr,
    },
    {
      name: t('calc.optimistic'),
      Revenue: profitSummary.scenarios.optimistic.revenueInr,
      Profit: profitSummary.scenarios.optimistic.profitInr,
    },
  ];

  // Crop Health Disease Check State
  const [diseaseBusy, setDiseaseBusy] = useState(false);
  const [diseaseError, setDiseaseError] = useState<string | null>(null);
  const [diseaseCrop, setDiseaseCrop] = useState(
    activeParcel?.currentCrop || 'Finger Millet (Ragi)'
  );

  const processLeafPayload = async (base64: string, mimeType: string) => {
    if (!activeParcel) return;
    setDiseaseBusy(true);
    setDiseaseError(null);
    try {
      const res = await apiClient.analyzeCropHealth(base64, mimeType, diseaseCrop, language);
      if (res?.error || res?.errorCode) {
        setDiseaseError(
          res.error ||
            t(`errors.${res.errorCode}`, { defaultValue: `Crop inspection failed (${res.errorCode}).` })
        );
        return;
      }
      const healthData = (res?.parsed && typeof res.parsed === 'object' ? res.parsed : res) as Record<string, unknown>;
      await saveHealthReport({
        id: `hr_${Date.now()}`,
        parcelId: activeParcel.id,
        cropName: diseaseCrop,
        createdAt: new Date().toISOString(),
        symptomsSummary: String(
          res.symptomsSummary || healthData.visibleEvidence || healthData.possibleIssue || 'Visual leaf inspection uploaded.'
        ),
        possibilities: Array.isArray(res.possibilities) ? res.possibilities : [],
        safeActions: Array.isArray(res.safeActions) ? res.safeActions : [],
        disclaimer:
          String(
            res.disclaimer ||
              'Visual inspection suggests possibilities only — never chemical pesticide doses. Check product label, KVK, or call Kisan Call Centre 1800-180-1551.'
          ),
        escalatedToExpert: false,
      });
    } catch {
      setDiseaseError(
        'Could not inspect crop leaf photo right now. You can escalate directly to an agri expert.'
      );
    } finally {
      setDiseaseBusy(false);
    }
  };

  const handleLeafUpload = async (file: File | undefined) => {
    if (!file || !activeParcel) return;
    const { base64, mimeType } = await compressImageUnder300KB(file);
    await processLeafPayload(base64, mimeType);
  };

  const handleLeafCapturedPayload = async (payload: CapturedPhotoPayload) => {
    await processLeafPayload(payload.base64, payload.mimeType);
  };

  // Diary & Expenses State
  const [entryText, setEntryText] = useState('');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryCategory, setEntryCategory] = useState<'diary' | 'expense' | 'revenue'>('expense');
  const [entryNotes, setEntryNotes] = useState('');

  useEffect(() => {
    if (!voice.transcript) return;
    const tr = voice.transcript;
    setEntryText(tr);
    const numMatch = tr.match(/(\d[\d,]*)/);
    if (numMatch) {
      setEntryAmount(numMatch[1].replace(/,/g, ''));
    }
    if (/sold|revenue|earned|income/i.test(tr)) {
      setEntryCategory('revenue');
    } else if (/spent|paid|bought|urea|seed|fertiliser|labour/i.test(tr)) {
      setEntryCategory('expense');
    } else {
      setEntryCategory('diary');
    }
  }, [voice.transcript]);

  const totalExpense = activities
    .filter((a) => a.category === 'expense')
    .reduce((sum, a) => sum + a.amountInr, 0);
  const totalRevenue = activities
    .filter((a) => a.category === 'revenue')
    .reduce((sum, a) => sum + a.amountInr, 0);

  const diaryAnalyticsData = useMemo(() => {
    const byDate = new Map<string, { date: string; Expense: number; Revenue: number }>();
    for (const a of activities) {
      const key = a.date || '—';
      const cur = byDate.get(key) || { date: key, Expense: 0, Revenue: 0 };
      if (a.category === 'expense') cur.Expense += a.amountInr;
      if (a.category === 'revenue') cur.Revenue += a.amountInr;
      byDate.set(key, cur);
    }
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [activities]);

  // Market & Produce Listing Form
  const [listingCrop, setListingCrop] = useState('Finger Millet (Ragi)');
  const [listingVariety, setListingVariety] = useState('GPU-28');
  const [listingQty, setListingQty] = useState('12');
  const [listingPrice, setListingPrice] = useState('4300');
  const [listingGrade] = useState<'A' | 'B' | 'FAQ'>('A');
  const [schemeStateFilter, setSchemeStateFilter] = useState('All');
  const [alertCommodity, setAlertCommodity] = useState('Finger Millet (Ragi)');
  const [alertTargetPrice, setAlertTargetPrice] = useState('4200');

  const checklistSteps = useMemo(
    () =>
      getFirstRunChecklist(user?.startIntent || 'farm_own_land', farmerHasParcels, t),
    [farmerHasParcels, t, user?.startIntent]
  );
  const completedSteps = user?.firstRunChecklistDone || [];
  const isOwnerOfActiveParcel = Boolean(
    activeParcel &&
      (activeParcel.ownerUid === effectiveFarmerUid || activeParcel.ownerId === effectiveFarmerUid)
  );

  useRegisterAction('farm.add_parcel', {
    run: () => {
      if (activeSection !== 'farm') navigate('/farmer/farm');
      setShowAddParcel(true);
      return { ok: true, status: 'executed', message: t('farmer.addParcelBtn') };
    },
  });

  useRegisterAction('farm.open_soil_check', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setFarmTool('soil');
      if (activeSection !== 'farm') navigate('/farmer/farm?tool=soil');
      return { ok: true, status: 'executed', message: t('farmer.toolSoil') };
    },
  });

  useRegisterAction('farm.open_crop_advice', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setLedgerTab('grow');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=grow');
      return { ok: true, status: 'executed', message: t('farmer.toolCrops') };
    },
  });

  useRegisterAction('farm.open_cost_profit', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setLedgerTab('grow');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=grow');
      return { ok: true, status: 'executed', message: t('farmer.toolCost') };
    },
  });

  useRegisterAction('farm.toggle_rain_fails', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setLedgerTab('grow');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=grow');
      setCostInput((prev) => ({ ...prev, rainFails: !prev.rainFails }));
      return { ok: true, status: 'executed', message: t('farmer.rainFailsToggle') };
    },
  });

  useRegisterAction('farm.open_disease_check', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setFarmTool('health');
      if (activeSection !== 'farm') navigate('/farmer/farm?tool=health');
      return { ok: true, status: 'executed', message: t('farmer.toolHealth') };
    },
  });

  useRegisterAction('farm.open_diary', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setLedgerTab('books');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=books');
      return { ok: true, status: 'executed', message: t('farmer.toolDiary') };
    },
  });

  useRegisterAction('farm.log_diary_entry', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: async (params) => {
      setLedgerTab('books');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=books');
      const rawTitle = typeof params.title === 'string' ? params.title.trim() : '';
      if (activeParcel && rawTitle) {
        const category =
          params.category === 'revenue' || params.category === 'diary' ? params.category : 'expense';
        const amountInr = Number(params.amountInr) || 0;
        await logFarmActivity({
          parcelId: activeParcel.id,
          category,
          title: rawTitle,
          amountInr,
          date: new Date().toISOString().slice(0, 10),
          notes: '',
        });
        return {
          ok: true,
          status: 'executed',
          message: amountInr > 0 ? `${rawTitle} (₹${amountInr})` : rawTitle,
        };
      }
      return { ok: true, status: 'executed', message: t('farmer.toolDiary') };
    },
  });

  useRegisterAction('farm.open_schemes', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setFarmTool('schemes');
      if (activeSection !== 'farm') navigate('/farmer/farm?tool=schemes');
      return { ok: true, status: 'executed', message: t('farmer.toolSchemes') };
    },
  });

  useRegisterAction('farm.open_satellite', {
    availability: () => ({ available: Boolean(activeParcel) }),
    run: () => {
      setFarmTool('phase3');
      if (activeSection !== 'farm') navigate('/farmer/farm?tool=phase3');
      return { ok: true, status: 'executed', message: t('farmer.toolPhase3') };
    },
  });

  useRegisterAction('farm.lease_out_part', {
    availability: () => ({ available: Boolean(isOwnerOfActiveParcel && activeParcel) }),
    run: () => {
      if (!activeParcel) {
        return { ok: false, status: 'unavailable', message: t('farmer.emptyPlotsTitle') };
      }
      if (activeSection !== 'farm') navigate('/farmer/farm');
      setLeasedAcresInput(
        String(Math.max(0.5, Number((activeParcel.areaAcres / 2).toFixed(2))))
      );
      setLeaseSheetOpen(true);
      return { ok: true, status: 'executed', message: t('farmer.leaseOutPartBtn') };
    },
  });

  useRegisterAction('market.open_mandi_prices', {
    run: () => {
      setLedgerTab('books');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=books');
      setTimeout(() => {
        document
          .querySelector('[data-voice-target="market-mandi-section"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return { ok: true, status: 'executed', message: t('mandiPrices') };
    },
  });

  useRegisterAction('market.create_produce_listing', {
    run: async (params) => {
      setLedgerTab('books');
      if (activeSection !== 'ledger') navigate('/farmer/ledger?tab=books');
      const cropName =
        typeof params.crop === 'string' && params.crop.trim()
          ? params.crop.trim()
          : listingCrop;
      const qty = Number(params.quantityQuintals) || Number(listingQty) || 5;
      const price = Number(params.askPriceInrPerQuintal) || Number(listingPrice) || 4000;
      await createProduceListing({
        crop: cropName,
        variety: listingVariety,
        quantityQuintals: qty,
        grade: listingGrade,
        harvestDate: new Date().toISOString().slice(0, 10),
        district: activeParcel?.district || user?.district || 'Mandya',
        state: activeParcel?.state || user?.state || 'Karnataka',
        askPriceInrPerQuintal: price,
        pickupOrDelivery: 'both',
        certifications: ['Farmer declared quality'],
      });
      return {
        ok: true,
        status: 'executed',
        message: `${cropName} · ${qty} ${t('common.qtl')}`,
      };
    },
  });

  return (
    <div className="space-y-5 min-w-0">
      {/* ==================== FARMER HOME ==================== */}
      {activeSection === 'home' && (
        <div className="space-y-5 min-w-0">
          {notifPerm === 'default' && !notifPromptDismissed && (
            <Card variant="highlight" padding="sm" className="flex flex-wrap items-center justify-between gap-3 border border-[#1B5E20]/30">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Bell className="w-5 h-5 text-[#1B5E20] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1A2419]">
                    {t('farmer.allowNotificationsTitle')}
                  </div>
                  <p className="text-xs text-[#526050]">
                    {t('farmer.allowNotificationsDesc')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 max-w-full">
                <Button size="compact" onClick={() => void handleRequestNotifications()}>
                  {t('farmer.allowNotificationsBtn')}
                </Button>
                <Button size="compact" variant="ghost" onClick={() => setNotifPromptDismissed(true)}>
                  {t('common.dismiss')}
                </Button>
              </div>
            </Card>
          )}
          {/* Landless vs Landed Farmer Hero */}
          {!farmerHasParcels ? (
            <Card variant="highlight" className="space-y-4">
              <div className="space-y-1.5">
                <Chip tone="green">{t('farmer.readyChip')}</Chip>
                <h1 className="text-2xl font-bold text-[#1A2419]">{t('farmer.findLandTitle')}</h1>
                <p className="text-sm text-[#526050] leading-relaxed">
                  {t('farmer.findLandDesc')}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => navigate('/farmer/offers')}>
                  <Compass className="w-5 h-5 shrink-0" />
                  <span>{t('farmer.findLandTitle')}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Button>
                <Button variant="secondary" onClick={() => navigate('/farmer/farm')}>
                  <Plus className="w-5 h-5 shrink-0" />
                  <span>{t('farmer.addOwnPlotBtn')}</span>
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip tone="green">
                      {t('farmer.activePlot')} · {activeParcel?.district}, {activeParcel?.state}
                    </Chip>
                    {activeParcel?.leasedFromMaskedLabel && (
                      <Chip tone="amber">
                        {t('farmer.leasedFrom', {
                          name: activeParcel.leasedFromMaskedLabel.replace(/^Leased from\s+/i, ''),
                        })}
                      </Chip>
                    )}
                  </div>
                  <h1 className="text-2xl font-bold text-[#1A2419]">
                    {activeParcel?.name || t('navMyFarm')}
                  </h1>
                  <div className="text-sm text-[#526050]">
                    <span className="tabular-nums font-semibold">
                      {activeParcel?.areaAcres} {t('common.acres')}
                    </span>{' '}
                    · {activeParcel?.soilType ? t(`enum.soilType.${activeParcel.soilType}`, { defaultValue: activeParcel.soilType }) : ''} ·{' '}
                    {activeParcel?.waterSource ? t(`enum.waterSource.${activeParcel.waterSource}`, { defaultValue: activeParcel.waterSource }) : ''} ·{' '}
                    {t('farmer.cropLabel')}: {activeParcel?.currentCrop}
                  </div>
                </div>
                <select
                  aria-label={t('farmer.selectParcelAria')}
                  value={activeParcel?.id || ''}
                  onChange={(e) => setSelectedParcelId(e.target.value)}
                  className={`${INPUT_CLASS} w-full sm:w-auto sm:min-w-[14rem]`}
                >
                  {farmerOperatedParcels.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.areaAcres} {t('common.acShort')})
                      {p.leasedFromMaskedLabel ? ` · ${t('farmer.leased')}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                <Button
                  className="justify-between text-left"
                  onClick={() => navigate('/farmer/farm?tool=soil')}
                >
                  <span>
                    <span className="block font-bold">{t('checkSoil')}</span>
                    <span className="block text-xs font-normal text-white/85">
                      {t('farmer.soilCheckDesc')}
                    </span>
                  </span>
                  <Camera className="w-5 h-5 shrink-0" />
                </Button>

                <Button
                  variant="secondary"
                  className="justify-between text-left border-[#1B5E20]"
                  onClick={() => navigate('/farmer/ledger?tab=grow')}
                >
                  <span>
                    <span className="block font-bold text-[#1B5E20]">{t('whatToGrow')}</span>
                    <span className="block text-xs font-normal text-[#526050]">
                      {t('farmer.cropAdviceDesc')}
                    </span>
                  </span>
                  <Sprout className="w-5 h-5 text-[#1B5E20] shrink-0" />
                </Button>

                <Button
                  variant="ghost"
                  className="justify-between text-left"
                  onClick={() =>
                    openAskMitra(
                      `Give today's top field tip for ${activeParcel?.currentCrop} in ${activeParcel?.district}.`
                    )
                  }
                >
                  <span>
                    <span className="block font-bold">
                      {t('farmer.askMitraCard', { lang: language.toUpperCase() })}
                    </span>
                    <span className="block text-xs font-normal text-[#526050]">
                      {t('farmer.askMitraCardDesc')}
                    </span>
                  </span>
                  <Volume2 className="w-5 h-5 text-[#1B5E20] shrink-0" />
                </Button>
              </div>
            </Card>
          )}

          {/* 1-Tap Farming Tools Launcher (Soil, Weather, Mandi, Crop Disease, Satellite, Schemes) */}
          <Card className="space-y-3">
            <h2 className="text-base font-bold text-[#1A2419]">
              {t('farmer.quickToolsTitle', { defaultValue: 'Farming Tools' })}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => navigate('/farmer/farm?tool=soil')}
              >
                <Camera className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                <span className="leading-snug break-words">{t('farmer.toolSoil')}</span>
              </Button>
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => {
                  document.getElementById('home-weather-card')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                <CloudRain className="w-4 h-4 shrink-0 text-[#1E88E5]" />
                <span className="leading-snug break-words">{t('todayWeather')}</span>
              </Button>
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => navigate('/farmer/ledger?tab=books')}
              >
                <TrendingUp className="w-4 h-4 shrink-0 text-[#1B5E20]" />
                <span className="leading-snug break-words">{t('mandiPrices')}</span>
              </Button>
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => navigate('/farmer/farm?tool=health')}
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#C62828]" />
                <span className="leading-snug break-words">{t('farmer.toolHealth')}</span>
              </Button>
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => navigate('/farmer/farm?tool=phase3')}
              >
                <Compass className="w-4 h-4 shrink-0 text-[#1E88E5]" />
                <span className="leading-snug break-words">{t('farmer.toolPhase3')}</span>
              </Button>
              <Button
                size="compact"
                variant="secondary"
                className="justify-start"
                onClick={() => navigate('/farmer/farm?tool=schemes')}
              >
                <Landmark className="w-4 h-4 shrink-0 text-[#9A6700]" />
                <span className="leading-snug break-words">{t('farmer.toolSchemes')}</span>
              </Button>
            </div>
          </Card>

          {/* First-Run 3-Step Checklist */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1A2419]">{t('farmer.quickStartTitle')}</h2>
              <Chip tone="neutral">
                {completedSteps.length}/{checklistSteps.length} {t('common.done')}
              </Chip>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
              {checklistSteps.map((step, idx) => {
                const done = completedSteps.includes(step.id);
                return (
                  <Card key={step.id} variant={done ? 'highlight' : 'tint'} padding="sm" className="flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#1B5E20]">
                        <span>{t('common.stepN', { num: idx + 1 })}</span>
                        {done && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </div>
                      <div className="font-bold text-sm text-[#1A2419]">{step.title}</div>
                      <p className="text-xs text-[#526050]">{step.description}</p>
                    </div>
                    <Button
                      size="compact"
                      variant={done ? 'secondary' : 'primary'}
                      onClick={() => {
                        markChecklistStepDone(step.id);
                        navigate(step.route);
                      }}
                    >
                      {done ? t('common.openAgain') : t('common.startStep')}
                    </Button>
                  </Card>
                );
              })}
            </div>
          </Card>

          {/* Today's Weather & Mandi Summary */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card id="home-weather-card" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-[#1A2419]">
                  <CloudRain className="w-5 h-5 text-[#1E88E5] shrink-0" />
                  <span>{t('todayWeather')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <DataBadge
                    status={weather ? (isOnline ? 'LIVE' : 'CACHED') : 'SAMPLE'}
                    source={weather?.source || 'Open-Meteo'}
                    asOf={weather?.fetchedAt || lastDataUpdatedAt}
                  />
                  <Button
                    size="compact"
                    variant="ghost"
                    onClick={() =>
                      voice.speakText(`${irrigationAdvice.headline}. ${irrigationAdvice.reason}`)
                    }
                  >
                    <Volume2 className="w-4 h-4 shrink-0" /> {t('common.listen')}
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2.5">
                <Stat label={t('farmer.tempNow')} value={weather ? `${weather.current.tempC}°C` : '—'} />
                <Stat label={t('farmer.todayRain')} value={weather ? `${weather.current.rainMm} mm` : '—'} />
                <Stat
                  label={t('farmer.threeDayRain')}
                  value={weather ? `${weather.next3DaysRainMm} mm` : '—'}
                />
              </div>

              <Card variant="tint" padding="sm" className="space-y-2 border-[#1E88E5]/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#1A2419]">
                    {irrigationAdvice.headline}
                  </span>
                  <select
                    aria-label={t('farmer.growthStageAria')}
                    value={growthStage}
                    onChange={(e) => setGrowthStage(e.target.value as typeof growthStage)}
                    className="rounded-lg border border-[#E2DFD5] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="germination">{t('enum.growthStage.germination')}</option>
                    <option value="vegetative">{t('enum.growthStage.vegetative')}</option>
                    <option value="flowering">{t('enum.growthStage.flowering')}</option>
                    <option value="maturity">{t('enum.growthStage.maturity')}</option>
                  </select>
                </div>
                <p className="text-sm text-[#1A2419]">{irrigationAdvice.reason}</p>
                <div className="text-xs text-[#526050]">{irrigationAdvice.moistureSourceNote}</div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="font-semibold text-[#526050]">{t('farmer.soilFeelCheck')}</span>
                  {(['dry', 'moist', 'wet'] as const).map((m) => (
                    <Chip
                      key={m}
                      interactive
                      active={observedMoisture === m}
                      onClick={() => setObservedMoisture(m)}
                    >
                      {t(`enum.soilFeel.${m}`)}
                    </Chip>
                  ))}
                </div>
              </Card>
              <div className="text-xs text-[#526050]">
                {t('common.source')}: {weather?.source || 'Open-Meteo'}
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-[#1A2419]">
                  <TrendingUp className="w-5 h-5 text-[#1B5E20] shrink-0" />
                  <span>{t('mandiPrices')}</span>
                </div>
                <Button size="compact" variant="secondary" onClick={() => navigate('/farmer/ledger?tab=books')}>
                  {t('farmer.openMarketBtn')}
                </Button>
              </div>
              <div className="divide-y divide-[#E2DFD5]">
                {mandiPrices.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1A2419]">{m.commodity}</div>
                      <div className="text-xs text-[#526050]">
                        {m.market} · {m.arrivalDate} {m.isDemo ? `· ${t('common.demoData')}` : ''}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-bold text-[#1B5E20]">
                        {formatINR(m.modalPrice)}
                        {t('common.perQtl')}
                      </div>
                      <div className="text-xs text-[#526050]">
                        {formatINR(m.minPrice)}–{formatINR(m.maxPrice)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Card variant="tint" padding="sm" className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{t('farmer.seasonLedgerBalance')}</span>
                <span className="tabular-nums font-bold text-[#1B5E20]">
                  +{formatINR(totalRevenue - totalExpense)} ({t('farmer.entriesCount', { count: activities.length })})
                </span>
              </Card>
            </Card>
          </section>
        </div>
      )}

      {/* ==================== MY FARM ==================== */}
      {activeSection === 'farm' && (
        <div className="space-y-5 min-w-0">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-[#1A2419]">{t('farmer.myPlotsTitle')}</h1>
                <p className="text-xs text-[#526050]">{t('farmer.myPlotsDesc')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isOwnerOfActiveParcel && activeParcel && (
                  <Button
                    size="compact"
                    variant="amber"
                    data-voice-target="farm-lease-out-btn"
                    onClick={() => {
                      setLeasedAcresInput(
                        String(Math.max(0.5, Number((activeParcel.areaAcres / 2).toFixed(2))))
                      );
                      setLeaseSheetOpen(true);
                    }}
                  >
                    <Landmark className="w-4 h-4 shrink-0" />
                    <span>{t('farmer.leaseOutPartBtn')}</span>
                  </Button>
                )}
                <Button
                  size="compact"
                  variant="secondary"
                  data-voice-target="farm-add-parcel"
                  onClick={() => setShowAddParcel((v) => !v)}
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{t('farmer.addParcelBtn')}</span>
                </Button>
              </div>
            </div>

            {farmerOperatedParcels.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {farmerOperatedParcels.map((p) => {
                  const leasedText = p.leasedFromMaskedLabel
                    ? t('farmer.leasedFrom', {
                        name: p.leasedFromMaskedLabel.replace(/^Leased from\s+/i, ''),
                      })
                    : null;
                  return (
                    <Chip
                      key={p.id}
                      interactive
                      active={p.id === activeParcel?.id}
                      onClick={() => setSelectedParcelId(p.id)}
                      className="flex-wrap text-left"
                    >
                      <span>
                        {p.name} · {p.areaAcres} {t('common.acShort')}
                      </span>
                      {leasedText && <span className="opacity-85">({leasedText})</span>}
                    </Chip>
                  );
                })}
              </div>
            )}

            {activeParcel?.leasedFromMaskedLabel && (
              <Card variant="warning" padding="sm" className="text-xs text-[#1A2419]">
                {t('farmer.leasedInNotice', { label: activeParcel.leasedFromMaskedLabel })}
              </Card>
            )}

            {showAddParcel && (
              <Card variant="tint" padding="md" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-base">{t('farmer.registerPlotTitle')}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="compact"
                      disabled={parcelGpsBusy}
                      onClick={handleUseParcelGps}
                    >
                      <LocateFixed className="w-4 h-4 shrink-0" />
                      <span>
                        {parcelGpsBusy ? t('common.detecting_location') : t('common.use_current_location')}
                      </span>
                    </Button>
                    {parcelGpsMsg && (
                      <span className="text-xs text-[#1B5E20] font-medium">{parcelGpsMsg}</span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                  <Field label={t('farmer.plotNameLabel')} htmlFor="new-plot-name">
                    <input
                      id="new-plot-name"
                      type="text"
                      value={newParcelName}
                      onChange={(e) => setNewParcelName(e.target.value)}
                      placeholder={t('farmer.plotNamePlaceholder')}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label={t('farmer.stateLgdLabel')} htmlFor="new-plot-state">
                    <select
                      id="new-plot-state"
                      value={newState}
                      onChange={(e) => {
                        const s =
                          LGD_LOCATIONS.find((x) => x.state === e.target.value) || LGD_LOCATIONS[0];
                        setNewState(s.state);
                        setNewDistrict(s.districts[0].name);
                        setNewTaluk(s.districts[0].taluks[0].name);
                        setNewVillage(s.districts[0].taluks[0].villages[0]);
                        setPinCoords({ lat: s.districts[0].lat, lng: s.districts[0].lng });
                      }}
                      className={INPUT_CLASS}
                    >
                      {!LGD_LOCATIONS.some((s) => s.state === newState) && newState && (
                        <option key={newState} value={newState}>{newState}</option>
                      )}
                      {LGD_LOCATIONS.map((s) => (
                        <option key={s.state}>{s.state}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('onboarding.districtLabel')} htmlFor="new-plot-district">
                    <select
                      id="new-plot-district"
                      value={newDistrict}
                      onChange={(e) => {
                        const d =
                          stateObj.districts.find((x) => x.name === e.target.value) ||
                          stateObj.districts[0];
                        setNewDistrict(d.name);
                        setNewTaluk(d.taluks[0].name);
                        setNewVillage(d.taluks[0].villages[0]);
                        setPinCoords({ lat: d.lat, lng: d.lng });
                      }}
                      className={INPUT_CLASS}
                    >
                      {!stateObj.districts.some((d) => d.name === newDistrict) && newDistrict && (
                        <option key={newDistrict} value={newDistrict}>{newDistrict}</option>
                      )}
                      {stateObj.districts.map((d) => (
                        <option key={d.name}>{d.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('onboarding.talukLabel')} htmlFor="new-plot-taluk">
                    <select
                      id="new-plot-taluk"
                      value={newTaluk}
                      onChange={(e) => {
                        const tk =
                          distObj.taluks.find((x) => x.name === e.target.value) || distObj.taluks[0];
                        setNewTaluk(tk.name);
                        setNewVillage(tk.villages[0]);
                      }}
                      className={INPUT_CLASS}
                    >
                      {!distObj.taluks.some((tk) => tk.name === newTaluk) && newTaluk && (
                        <option key={newTaluk} value={newTaluk}>{newTaluk}</option>
                      )}
                      {distObj.taluks.map((tk) => (
                        <option key={tk.name}>{tk.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('onboarding.villageLabel')} htmlFor="new-plot-village">
                    <select
                      id="new-plot-village"
                      value={newVillage}
                      onChange={(e) => setNewVillage(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {!talukObj.villages.some((v) => v === newVillage) && newVillage && (
                        <option key={newVillage} value={newVillage}>{newVillage}</option>
                      )}
                      {talukObj.villages.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('farmer.surveyPrivateLabel')} htmlFor="new-plot-survey">
                    <input
                      id="new-plot-survey"
                      type="text"
                      value={newSurvey}
                      onChange={(e) => setNewSurvey(e.target.value)}
                      placeholder={t('farmer.surveyPlaceholder')}
                      className={INPUT_CLASS}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3 items-end">
                  <Field label={t('farmer.areaValueLabel')} htmlFor="new-plot-area">
                    <input
                      id="new-plot-area"
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={areaInput}
                      onChange={(e) => setAreaInput(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </Field>
                  <Field label={t('farmer.localUnitLabel')} htmlFor="new-plot-unit">
                    <select
                      id="new-plot-unit"
                      value={areaUnit}
                      onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                      className={INPUT_CLASS}
                    >
                      <option value="gunta">{t('farmer.unitGunta')}</option>
                      <option value="acre">{t('farmer.unitAcre')}</option>
                      <option value="hectare">{t('farmer.unitHectare')}</option>
                      <option value="cent">{t('farmer.unitCent')}</option>
                    </select>
                  </Field>
                  <Stat
                    label={t('farmer.convertedAreaLabel')}
                    value={`${computedAcres} ${t('common.acres')}`}
                    tone="green"
                  />
                  <Field label={t('farmer.waterSourceLabel')} htmlFor="new-plot-water">
                    <select
                      id="new-plot-water"
                      value={newWater}
                      onChange={(e) => setNewWater(e.target.value as LandParcel['waterSource'])}
                      className={INPUT_CLASS}
                    >
                      <option value="rainfed">{t('enum.waterSource.rainfed')}</option>
                      <option value="borewell">{t('enum.waterSource.borewell')}</option>
                      <option value="canal">{t('enum.waterSource.canal')}</option>
                      <option value="open_well">{t('enum.waterSource.open_well')}</option>
                      <option value="pond">{t('enum.waterSource.pond')}</option>
                    </select>
                  </Field>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                  <Field label={t('farmer.soilTypeLabel')} htmlFor="new-plot-soil">
                    <select
                      id="new-plot-soil"
                      value={newSoilType}
                      onChange={(e) => setNewSoilType(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="Red Loam">{t('enum.soilType.Red Loam')}</option>
                      <option value="Black Cotton">{t('enum.soilType.Black Cotton')}</option>
                      <option value="Sandy Loam">{t('enum.soilType.Sandy Loam')}</option>
                      <option value="Clay Loam">{t('enum.soilType.Clay Loam')}</option>
                      <option value="Alluvial Loam">{t('enum.soilType.Alluvial Loam')}</option>
                    </select>
                  </Field>
                  <Field label={t('farmer.irrigationTypeLabel')} htmlFor="new-plot-irrigation">
                    <select
                      id="new-plot-irrigation"
                      value={newIrrigation}
                      onChange={(e) =>
                        setNewIrrigation(e.target.value as LandParcel['irrigationType'])
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="rainfed">{t('enum.irrigationType.rainfed')}</option>
                      <option value="drip">{t('enum.irrigationType.drip')}</option>
                      <option value="sprinkler">{t('enum.irrigationType.sprinkler')}</option>
                      <option value="flood">{t('enum.irrigationType.flood')}</option>
                    </select>
                  </Field>
                  <Field label={t('farmer.currentCropLabel')} htmlFor="new-plot-crop">
                    <input
                      id="new-plot-crop"
                      type="text"
                      value={newCrop}
                      onChange={(e) => setNewCrop(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </Field>
                </div>

                {!lowDataMode && (
                  <LeafletParcelMap
                    centerLat={pinCoords.lat}
                    centerLng={pinCoords.lng}
                    zoom={10}
                    markers={[
                      {
                        id: 'new',
                        lat: pinCoords.lat,
                        lng: pinCoords.lng,
                        label: newParcelName || t('farmer.newParcelPin'),
                      },
                    ]}
                    onPickLocation={(lat, lng) => setPinCoords({ lat, lng })}
                    heightClass="h-48"
                  />
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={!newParcelName.trim() || computedAcres <= 0}
                    onClick={async () => {
                      const ok = await addParcel({
                        name: newParcelName.trim(),
                        state: newState,
                        district: newDistrict,
                        taluk: newTaluk,
                        village: newVillage,
                        areaAcres: computedAcres,
                        lat: pinCoords.lat,
                        lng: pinCoords.lng,
                        soilType: newSoilType,
                        waterSource: newWater,
                        irrigationType: newIrrigation,
                        ownershipStatus: 'owned',
                        currentCrop: newCrop,
                        roadAccess: 'paved',
                        surveyNumber: newSurvey || 'Not provided',
                      });
                      if (ok) {
                        setNewParcelName('');
                        setShowAddParcel(false);
                      }
                    }}
                  >
                    {t('farmer.saveParcelBtn')}
                  </Button>
                  <Button variant="secondary" onClick={() => setShowAddParcel(false)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </Card>
            )}
          </Card>

          {!activeParcel ? (
            <EmptyState
              icon={<Sprout className="w-7 h-7" />}
              title={t('farmer.emptyPlotsTitle')}
              description={t('farmer.emptyPlotsDesc')}
              actionLabel={t('farmer.addMyPlotAction')}
              onAction={() => setShowAddParcel(true)}
              secondaryLabel={t('farmer.findLandTitle')}
              onSecondaryAction={() => navigate('/farmer/offers')}
            />
          ) : (
            <>
              {/* Field Agronomy Tool Strip */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['soil', t('farmer.toolSoil')],
                    ['health', t('farmer.toolHealth')],
                    ['schemes', t('farmer.toolSchemes')],
                    ['phase3', t('farmer.toolPhase3')],
                  ] as const
                ).map(([key, label]) => (
                  <Chip
                    key={key}
                    interactive
                    active={farmTool === key}
                    data-voice-target={`farm-tool-${key}`}
                    onClick={() => setFarmTool(key)}
                  >
                    {label}
                  </Chip>
                ))}
                <Button
                  size="compact"
                  variant="ghost"
                  onClick={() => navigate('/farmer/ledger?tab=grow')}
                >
                  {t('navLedger', { defaultValue: 'Ledger' })} →
                </Button>
              </div>

              {/* 1. SOIL INTELLIGENCE */}
              {farmTool === 'soil' && (
                <div className="space-y-4">
                  <Card className="space-y-4">
                    <div>
                      <h2 className="text-xl font-bold">
                        {t('farmer.soilTitle', { name: activeParcel.name })}
                      </h2>
                      <p className="text-sm text-[#526050]">{t('farmer.soilDesc')}</p>
                    </div>

                    <SoilLayersSvg soilClass={activeParcel.soilType} />

                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
                      <div className="rounded-2xl border border-dashed border-[#1B5E20] bg-[#FAF6EC] p-4 flex flex-col gap-3">
                        <div className="flex items-center gap-2 font-bold text-[#1B5E20]">
                          <Camera className="w-5 h-5 shrink-0" />
                          <span>{t('farmer.uploadSoilPhotoTitle')}</span>
                        </div>
                        <span className="text-xs text-[#526050]">
                          {t('farmer.uploadSoilPhotoDesc')}
                        </span>
                        <CameraCaptureButton
                          disabled={soilBusy}
                          onCapture={(payload) => handleSoilCapturedPayload(payload, 'soil_photo')}
                        />
                      </div>

                      <div className="rounded-2xl border border-dashed border-[#6D4C41] bg-[#FAF6EC] p-4 flex flex-col gap-3">
                        <div className="flex items-center gap-2 font-bold text-[#6D4C41]">
                          <FilePlus2 className="w-5 h-5 shrink-0" />
                          <span>{t('farmer.uploadShcTitle')}</span>
                        </div>
                        <span className="text-xs text-[#526050]">
                          {t('farmer.uploadShcDesc')}
                        </span>
                        <CameraCaptureButton
                          disabled={soilBusy}
                          onCapture={(payload) => handleSoilCapturedPayload(payload, 'shc_extract')}
                        />
                      </div>
                    </div>

                    {soilBusy && (
                      <div className="text-sm font-semibold text-[#1B5E20]">
                        {t('farmer.inspectingSoil')}
                      </div>
                    )}
                    {soilStatusMsg && (
                      <Card
                        variant={soilIsError ? 'warning' : 'highlight'}
                        padding="sm"
                        className="text-sm flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>{soilStatusMsg}</span>
                        {soilIsError && lastSoilPayload && !soilBusy && (
                          <Button
                            size="compact"
                            variant="secondary"
                            onClick={() =>
                              void processSoilPayload(
                                lastSoilPayload.base64,
                                lastSoilPayload.mimeType,
                                lastSoilPayload.kb,
                                lastSoilPayload.mode
                              )
                            }
                          >
                            {t('common.retry', { defaultValue: 'Retry' })}
                          </Button>
                        )}
                      </Card>
                    )}

                    <Card variant="tint" padding="sm" className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase text-[#1565C0]">
                          {t('farmer.regionalDatasetTitle')}
                        </div>
                        <div className="flex items-center gap-2">
                          <DataBadge
                            status={
                              liveSoilGrids
                                ? (liveSoilGrids.freshnessStatus === 'CACHED' ? 'CACHED' : 'LIVE')
                                : 'UNAVAILABLE'
                            }
                            source={liveSoilGrids?.sourceName || 'ISRIC SoilGrids v2.0'}
                            asOf={liveSoilGrids?.observedAt}
                            compact
                          />
                          {!soilGridsLoading && (
                            <Button
                              size="compact"
                              variant="ghost"
                              onClick={() => void loadIndependentSoilGrids()}
                            >
                              {t('common.retry', { defaultValue: 'Refresh' })}
                            </Button>
                          )}
                        </div>
                      </div>
                      {soilGridsLoading ? (
                        <div className="text-xs text-[#526050]">{t('common.loading', { defaultValue: 'Loading...' })}</div>
                      ) : liveSoilGrids ? (
                        <div className="space-y-1 text-xs text-[#1A2419]">
                          <div className="tabular-nums">
                            {t('farmer.claySandLine', {
                              ph: liveSoilGrids.ph ?? '—',
                              clay: liveSoilGrids.clayPct ?? '—',
                              sand: liveSoilGrids.sandPct ?? '—',
                            })}
                          </div>
                          {(typeof liveSoilGrids.soilTempC === 'number' ||
                            typeof liveSoilGrids.soilMoisture0to1cm === 'number') && (
                            <div className="text-[#1565C0] font-medium tabular-nums">
                              {typeof liveSoilGrids.soilTempC === 'number'
                                ? `${t('farmer.soilTempLabel')}: ${liveSoilGrids.soilTempC}°C`
                                : ''}
                              {typeof liveSoilGrids.soilTempC === 'number' &&
                              typeof liveSoilGrids.soilMoisture0to1cm === 'number'
                                ? ' · '
                                : ''}
                              {typeof liveSoilGrids.soilMoisture0to1cm === 'number'
                                ? `${t('farmer.soilMoistureLabel')}: ${Math.round(liveSoilGrids.soilMoisture0to1cm * 100)}%`
                                : ''}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-[#6D4C00]">
                          {soilGridsError || t('errors.SOILGRIDS_FETCH_FAILED')}
                        </div>
                      )}
                    </Card>

                    <Card variant="tint" padding="sm" className="space-y-3">
                      <div className="font-bold text-sm">{t('farmer.enterShcTitle')}</div>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3">
                        <Field label={t('farmer.phLabel')} htmlFor="shc-ph">
                          <input
                            id="shc-ph"
                            value={shcPh}
                            onChange={(e) => setShcPh(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                        <Field label={t('farmer.nitrogenLabel')} htmlFor="shc-n">
                          <input
                            id="shc-n"
                            value={shcN}
                            onChange={(e) => setShcN(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                        <Field label={t('farmer.phosphorusLabel')} htmlFor="shc-p">
                          <input
                            id="shc-p"
                            value={shcP}
                            onChange={(e) => setShcP(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                        <Field label={t('farmer.potassiumLabel')} htmlFor="shc-k">
                          <input
                            id="shc-k"
                            value={shcK}
                            onChange={(e) => setShcK(e.target.value)}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                      </div>
                      <Field label={t('farmer.fieldNotesLabel')} htmlFor="soil-notes">
                        <input
                          id="soil-notes"
                          type="text"
                          value={soilNotes}
                          onChange={(e) => setSoilNotes(e.target.value)}
                          placeholder={t('farmer.fieldNotesPlaceholder')}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <label className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shcConfirmed}
                          onChange={(e) => setShcConfirmed(e.target.checked)}
                          className="h-5 w-5 accent-[#1B5E20]"
                        />
                        <span>{t('farmer.shcConfirmCheckbox')}</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="compact"
                          disabled={!shcConfirmed}
                          onClick={handleSaveShcManual}
                        >
                          {t('farmer.saveShcBtn')}
                        </Button>
                        <Button
                          size="compact"
                          variant="secondary"
                          disabled={!soilNotes.trim()}
                          onClick={handleSaveSoilNotesOnly}
                        >
                          {t('farmer.saveNotesBtn')}
                        </Button>
                      </div>
                    </Card>
                  </Card>

                  {parcelSoilHistory.map((item) => (
                    <Card key={item.id} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526050]">
                        <span>
                          {t('farmer.recordedOn', {
                            date: new Date(item.createdAt).toLocaleDateString('en-IN'),
                          })}
                        </span>
                        {user?.isDemo && item.id.includes('demo') && (
                          <Chip tone="amber">{t('common.demoData')}</Chip>
                        )}
                      </div>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                        <Card variant="tint" padding="sm" className="space-y-1.5">
                          <div className="text-xs font-bold uppercase text-[#6D4C41]">
                            {t('farmer.visualCheckTitle')}
                          </div>
                          {item.visualObservation ? (
                            <>
                              <div className="font-semibold text-sm">
                                {item.visualObservation.soilClass} · {item.visualObservation.texture}
                              </div>
                              <p className="text-xs text-[#526050]">
                                {item.visualObservation.plainExplanation}
                              </p>
                              <div className="text-xs font-medium text-[#6D4C00]">
                                {item.visualObservation.limitations[0]}
                              </div>
                            </>
                          ) : (
                            <div className="text-xs text-[#526050]">
                              {t('farmer.noPhotoUploaded')}
                            </div>
                          )}
                        </Card>

                        <Card variant="tint" padding="sm" className="space-y-1.5">
                          <div className="text-xs font-bold uppercase text-[#1565C0]">
                            {t('farmer.regionalDatasetTitle')}
                          </div>
                          {item.regionalDataset ? (
                            <>
                              <div className="text-xs text-[#526050]">
                                {item.regionalDataset.sourceName}
                              </div>
                              <div className="text-sm tabular-nums">
                                {t('farmer.claySandLine', {
                                  ph: item.regionalDataset.ph ?? '—',
                                  clay: item.regionalDataset.clayPct ?? '—',
                                  sand: item.regionalDataset.sandPct ?? '—',
                                })}
                              </div>
                              {(typeof item.regionalDataset.soilTempC === 'number' ||
                                typeof item.regionalDataset.soilMoisture0to1cm === 'number') && (
                                <div className="text-xs text-[#1565C0] font-medium tabular-nums">
                                  {typeof item.regionalDataset.soilTempC === 'number'
                                    ? `${t('farmer.soilTempLabel')}: ${item.regionalDataset.soilTempC}°C`
                                    : ''}
                                  {typeof item.regionalDataset.soilTempC === 'number' &&
                                  typeof item.regionalDataset.soilMoisture0to1cm === 'number'
                                    ? ' · '
                                    : ''}
                                  {typeof item.regionalDataset.soilMoisture0to1cm === 'number'
                                    ? `${t('farmer.soilMoistureLabel')}: ${Math.round(item.regionalDataset.soilMoisture0to1cm * 100)}%`
                                    : ''}
                                </div>
                              )}
                              <div className="text-xs font-medium text-[#6D4C00]">
                                {t('farmer.regionalEstimateNote')}
                              </div>
                            </>
                          ) : (
                            <div className="text-xs text-[#526050]">
                              {t('farmer.soilGridsUnavailable')}
                            </div>
                          )}
                        </Card>

                        <Card variant="tint" padding="sm" className="space-y-1.5">
                          <div className="text-xs font-bold uppercase text-[#1B5E20]">
                            {t('farmer.labShcTitle')}
                          </div>
                          {item.labOrShcValues ? (
                            <>
                              <div className="text-xs font-semibold">
                                {item.labOrShcValues.labName}
                              </div>
                              <div className="text-sm tabular-nums">
                                pH {item.labOrShcValues.ph ?? '—'} · N{' '}
                                {item.labOrShcValues.nitrogenKgHa ?? '—'} · P{' '}
                                {item.labOrShcValues.phosphorusKgHa ?? '—'} · K{' '}
                                {item.labOrShcValues.potassiumKgHa ?? '—'} kg/ha
                              </div>
                              <div className="text-xs text-[#1B5E20]">
                                {t('farmer.userConfirmedLab')}
                              </div>
                            </>
                          ) : (
                            <div className="text-xs text-[#526050]">
                              {t('farmer.noShcAttached')}
                            </div>
                          )}
                        </Card>

                        <Card variant="tint" padding="sm" className="space-y-1.5">
                          <div className="text-xs font-bold uppercase text-[#526050]">
                            {t('farmer.userEnteredTitle')}
                          </div>
                          {item.userEnteredNotes ? (
                            <>
                              <div className="text-sm text-[#1A2419]">{item.userEnteredNotes}</div>
                              <div className="text-xs text-[#526050]">
                                {t('farmer.userEnteredHint')}
                              </div>
                            </>
                          ) : (
                            <div className="text-xs text-[#526050]">
                              {t('farmer.noUserNotes')}
                            </div>
                          )}
                        </Card>
                      </div>
                    </Card>
                  ))}
                </div>
              )}

              {/* 2. CROP HEALTH DISEASE CHECK */}
              {farmTool === 'health' && (
                <Card className="space-y-4">
                  <h2 className="text-xl font-bold">{t('farmer.diseaseTitle')}</h2>
                  <Card variant="warning" padding="sm" className="text-xs text-[#1A2419]">
                    {t('farmer.diseaseSafetyRule')}
                  </Card>

                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4 items-center">
                    <Field label={t('farmer.diseaseCropLabel')} htmlFor="disease-crop">
                      <input
                        id="disease-crop"
                        type="text"
                        value={diseaseCrop}
                        onChange={(e) => setDiseaseCrop(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <div className="rounded-xl border border-dashed border-[#1B5E20] bg-[#FAF6EC] p-3.5 space-y-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-[#1B5E20]">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>{t('farmer.uploadLeafTitle')}</span>
                      </span>
                      <CameraCaptureButton
                        disabled={diseaseBusy}
                        onCapture={handleLeafCapturedPayload}
                      />
                    </div>
                  </div>

                  {diseaseBusy && (
                    <div className="text-sm font-semibold text-[#1B5E20]">
                      {t('farmer.inspectingCrop')}
                    </div>
                  )}
                  {diseaseError && (
                    <Card
                      variant="danger"
                      padding="sm"
                      className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#C62828]"
                    >
                      <span>{diseaseError}</span>
                      <Button
                        size="compact"
                        variant="danger"
                        onClick={() =>
                          createExpertTicket(
                            t('farmer.diseaseCardSummary', { crop: diseaseCrop }),
                            diseaseError,
                            activeParcel?.id
                          )
                        }
                      >
                        {t('farmer.escalateExpertBtn')}
                      </Button>
                    </Card>
                  )}

                  {healthReports.map((hr) => (
                    <Card key={hr.id} variant="tint" padding="sm" className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sm">
                          {hr.cropName} — {t('farmer.visualInspectionSuffix')}
                        </span>
                        <Button
                          size="compact"
                          variant="secondary"
                          onClick={() =>
                            createExpertTicket(
                              t('farmer.diseaseFollowUp', { crop: hr.cropName }),
                              hr.symptomsSummary,
                              hr.parcelId
                            )
                          }
                        >
                          {t('farmer.escalateShortBtn')}
                        </Button>
                      </div>
                      <p className="text-sm">{hr.symptomsSummary}</p>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
                        {hr.possibilities.map((p, idx) => (
                          <Card key={idx} padding="sm" className="text-xs">
                            <strong>{p.name}</strong> (
                            {t('farmer.visualMatchPct', { pct: Math.round(p.confidence * 100) })}) —{' '}
                            {p.reasoning}
                          </Card>
                        ))}
                      </div>
                      <div className="text-xs text-[#526050]">{hr.disclaimer}</div>
                    </Card>
                  ))}

                  {expertTickets.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-[#E2DFD5]">
                      <div className="font-bold text-sm text-[#1A2419]">
                        {t('farmer.expertTriageTitle')}
                      </div>
                      {expertTickets.map((tk) => (
                        <Card key={tk.id} variant="tint" padding="sm" className="space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-sm text-[#1A2419]">{tk.topic}</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Chip tone={tk.requiresKvkHelpline ? 'amber' : 'green'}>
                                {tk.status.replace(/_/g, ' ')}
                              </Chip>
                              <button
                                type="button"
                                onClick={() =>
                                  setWhyTarget({
                                    targetType: 'expert_ticket',
                                    targetId: tk.id,
                                    targetLabel: tk.topic,
                                  })
                                }
                                className="underline text-[#526050] cursor-pointer"
                              >
                                {t('guardian.whyDecidedShort')}
                              </button>
                            </div>
                          </div>
                          {tk.autoAnswer && (
                            <p className="text-[#1A2419] leading-relaxed">{tk.autoAnswer}</p>
                          )}
                          {tk.autoSources && tk.autoSources.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#526050]">
                              <span>{t('common.source')}:</span>
                              {tk.autoSources.map((src, idx) => (
                                <a
                                  key={idx}
                                  href={src.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#1B5E20] font-semibold hover:underline"
                                >
                                  {src.title} <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ))}
                            </div>
                          )}
                          {tk.helplineInfo && (
                            <div className="text-[#6D4C41] font-medium">{tk.helplineInfo}</div>
                          )}
                        </Card>
                      ))}
                    </div>
                  )}
                </Card>
              )}

              {/* 3. SCHEMES & MSP */}
              {farmTool === 'schemes' && (
                <div className="space-y-5">
                  <Card className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-xl font-bold">{t('farmer.schemesTitle')}</h2>
                        <p className="text-sm text-[#526050]">{t('farmer.schemesSubtitle')}</p>
                      </div>
                      <select
                        aria-label={t('farmer.filterSchemesAria')}
                        value={schemeStateFilter}
                        onChange={(e) => setSchemeStateFilter(e.target.value)}
                        className={`${INPUT_CLASS} w-full sm:w-48`}
                      >
                        <option value="All">{t('farmer.allStates')}</option>
                        <option value="Karnataka">Karnataka</option>
                        <option value="All India">{t('farmer.allIndia')}</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
                      {schemes
                        .filter((s) => schemeStateFilter === 'All' || s.state === schemeStateFilter)
                        .map((s) => {
                          const fetchedIso = s.fetchedAt || s.lastVerifiedAt;
                          const isFreshScheme = isWithinFreshnessWindow(fetchedIso, 30);
                          return (
                            <Card key={s.id} variant="tint" padding="sm" className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">
                                <span className="text-[#1B5E20]">
                                  {s.category} · {s.state} · {t('farmer.verifiedDate', { date: fetchedIso })}
                                </span>
                                <DataBadge
                                  status={isFreshScheme ? 'CACHED' : 'SAMPLE'}
                                  source={s.state}
                                  asOf={fetchedIso}
                                  compact
                                />
                              </div>
                              <div className="font-bold text-base text-[#1A2419]">{s.name}</div>
                              {isFreshScheme ? (
                                <>
                                  <p className="text-sm text-[#526050]">{s.eligibilitySummary}</p>
                                  <p className="text-xs text-[#6D4C41]">
                                    {t('farmer.checklistPrefix')}: {s.missingInfoHint}
                                  </p>
                                </>
                              ) : (
                                <p className="text-xs text-[#9A6700]">{t('farmer.staleSchemeNote')}</p>
                              )}
                              <a
                                href={s.officialUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#1B5E20] hover:underline pt-1"
                              >
                                {t('farmer.officialPortal')} <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </a>
                            </Card>
                          );
                        })}
                    </div>
                  </Card>

                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-bold">{t('farmer.mspTitle')}</h3>
                      <DataBadge status="CACHED" source="CACP / PIB" compact />
                    </div>

                    <div className="md:hidden space-y-2.5">
                      {mspTable.map((row) => {
                        const isFreshMsp = isWithinFreshnessWindow(row.fetchedAt, 30);
                        return (
                          <Card key={row.crop} variant="tint" padding="sm" className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-sm text-[#1A2419]">{row.crop}</span>
                              {isFreshMsp ? (
                                <span className="tabular-nums font-bold text-sm text-[#1B5E20]">
                                  {formatINR(row.mspInrPerQuintal)}{t('common.perQtl')}
                                </span>
                              ) : (
                                <Chip tone="amber">{t('farmer.staleTag')}</Chip>
                              )}
                            </div>
                            <div className="text-xs text-[#526050]">
                              {t('farmer.seasonCol')}: {row.season} · {row.source} · {row.fetchedAt}
                            </div>
                            {row.sourceUrl && (
                              <a
                                href={row.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5E20] hover:underline"
                              >
                                {t('farmer.officialPortal')} <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </Card>
                        );
                      })}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="border-b border-[#E2DFD5] text-xs text-[#526050]">
                          <tr>
                            <th className="py-2 pr-4">{t('farmer.cropCol')}</th>
                            <th className="py-2 pr-4">{t('farmer.seasonCol')}</th>
                            <th className="py-2 pr-4">{t('farmer.mspCol')}</th>
                            <th className="py-2 pr-4">{t('common.lastUpdated')}</th>
                            <th className="py-2">{t('farmer.sourceCol')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2DFD5]">
                          {mspTable.map((row) => {
                            const isFreshMsp = isWithinFreshnessWindow(row.fetchedAt, 30);
                            return (
                              <tr key={row.crop}>
                                <td className="py-2.5 pr-4 font-semibold">{row.crop}</td>
                                <td className="py-2.5 pr-4 text-[#526050]">{row.season}</td>
                                <td className="py-2.5 pr-4 tabular-nums font-bold text-[#1B5E20]">
                                  {isFreshMsp ? (
                                    formatINR(row.mspInrPerQuintal)
                                  ) : (
                                    <span className="text-xs font-semibold text-[#9A6700]">
                                      {t('farmer.staleTag')}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 pr-4 text-xs text-[#526050] tabular-nums">
                                  {row.fetchedAt}
                                </td>
                                <td className="py-2.5 text-xs text-[#526050]">
                                  {row.sourceUrl ? (
                                    <a
                                      href={row.sourceUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-[#1B5E20] font-semibold hover:underline"
                                    >
                                      {row.source} <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ) : (
                                    row.source
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </div>
              )}

              {/* 4. SATELLITE NDVI & FPO */}
              {farmTool === 'phase3' && <Phase3Modules parcelId={activeParcel.id} />}
            </>
          )}
        </div>
      )}

      {/* ==================== LEDGER (GROW · PLAN · BOOKS & MANDI) ==================== */}
      {activeSection === 'ledger' && (
        <div className="space-y-5 min-w-0">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-bold text-[#1A2419]">
                  {t('navLedger', { defaultValue: 'Ledger' })}
                </h1>
                <p className="text-xs text-[#526050]">
                  {activeParcel
                    ? `${activeParcel.name} · ${activeParcel.areaAcres} ${t('common.acres')}`
                    : t('farmer.emptyPlotsDesc')}
                </p>
              </div>
              {farmerOperatedParcels.length > 0 && (
                <select
                  aria-label={t('farmer.selectParcelAria')}
                  value={activeParcel?.id || ''}
                  onChange={(e) => setSelectedParcelId(e.target.value)}
                  className={`${INPUT_CLASS} w-full sm:w-auto sm:min-w-[14rem]`}
                >
                  {farmerOperatedParcels.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.areaAcres} {t('common.acShort')})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Chip
                interactive
                active={ledgerTab === 'grow'}
                data-voice-target="farm-tool-crops"
                onClick={() => {
                  setLedgerTab('grow');
                  navigate('/farmer/ledger?tab=grow');
                }}
              >
                {t('farmer.ledgerTabGrow', { defaultValue: '1. What should I grow?' })}
              </Chip>
              <Chip
                interactive
                active={ledgerTab === 'plan'}
                data-voice-target="farm-tool-cost"
                onClick={() => {
                  setLedgerTab('plan');
                  navigate('/farmer/ledger?tab=plan');
                }}
              >
                {t('farmer.ledgerTabPlan', { defaultValue: '2. My crop plan' })}
              </Chip>
              <Chip
                interactive
                active={ledgerTab === 'books'}
                data-voice-target="farm-tool-diary"
                onClick={() => {
                  setLedgerTab('books');
                  navigate('/farmer/ledger?tab=books');
                }}
              >
                {t('farmer.ledgerTabBooks', { defaultValue: '3. My books & Mandi' })}
              </Chip>
            </div>
          </Card>

          {ledgerTab === 'grow' && (
            !activeParcel ? (
              <EmptyState
                icon={<Sprout className="w-7 h-7" />}
                title={t('farmer.emptyPlotsTitle')}
                description={t('farmer.emptyPlotsDesc')}
                actionLabel={t('farmer.addMyPlotAction')}
                onAction={() => navigate('/farmer/farm')}
                secondaryLabel={t('farmer.findLandTitle')}
                onSecondaryAction={() => navigate('/farmer/offers')}
              />
            ) : (
              <div className="space-y-5">
                <Card className="space-y-4">
                  <h2 className="text-xl font-bold">
                    {t('farmer.twoWayTitle', { name: activeParcel.name })}
                  </h2>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                    <Field label={t('farmer.seasonLabel')} htmlFor="crop-season">
                      <select
                        id="crop-season"
                        value={season}
                        onChange={(e) => setSeason(e.target.value as typeof season)}
                        className={INPUT_CLASS}
                      >
                        <option value="Kharif">{t('enum.season.Kharif')}</option>
                        <option value="Rabi">{t('enum.season.Rabi')}</option>
                        <option value="Summer">{t('enum.season.Summer')}</option>
                        <option value="Perennial">{t('enum.season.Perennial')}</option>
                      </select>
                    </Field>
                    <Field label={t('farmer.budgetPerAcreLabel')} htmlFor="crop-budget">
                      <input
                        id="crop-budget"
                        type="number"
                        step="1000"
                        value={budgetPerAcre}
                        onChange={(e) => setBudgetPerAcre(Number(e.target.value) || 0)}
                        className={`${INPUT_CLASS} tabular-nums`}
                      />
                    </Field>
                    <Field label={t('farmer.testAnyCropLabel')} htmlFor="crop-target">
                      <select
                        id="crop-target"
                        value={targetCropId}
                        onChange={(e) => setTargetCropId(e.target.value)}
                        className={INPUT_CLASS}
                      >
                        {crops.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameEn} ({t('farmer.waterNeed')}: {t(`enum.level.${c.waterNeed}`, { defaultValue: c.waterNeed })})
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {feasibility && (
                    <Card variant="tint" padding="sm" className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TrafficLightStatus
                          light={feasibility.targetResult.trafficLight}
                          label={`${feasibility.targetResult.crop.nameEn}: ${feasibility.verdictLabel} (${feasibility.targetResult.score}/100)`}
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Chip tone={targetCropPolicy?.showNumericRanges ? 'green' : 'amber'}>
                            {targetCropPolicy?.showNumericRanges
                              ? t('guardian.cropAutoChecked')
                              : t('guardian.cropNeedsReview')}
                          </Chip>
                          <button
                            type="button"
                            onClick={() =>
                              setWhyTarget({
                                targetType: 'crop_knowledge',
                                targetId: feasibility.targetResult.crop.id,
                                targetLabel: feasibility.targetResult.crop.nameEn,
                              })
                            }
                            className="text-xs underline text-[#526050] cursor-pointer"
                          >
                            {t('guardian.whyDecidedShort')}
                          </button>
                        </div>
                      </div>

                      {targetCropPolicy?.showNumericRanges ? (
                        <div className="text-xs text-[#1A2419] bg-white/80 rounded-xl p-2.5 border border-[#E2DFD5] space-y-1">
                          <div>
                            <strong>{t('farmer.indicativeNote')}</strong>{' '}
                            {t('farmer.estCostYield', {
                              minC: formatINR(feasibility.targetResult.indicativeCostPerAcre[0]),
                              maxC: formatINR(feasibility.targetResult.indicativeCostPerAcre[1]),
                              minY: feasibility.targetResult.indicativeYieldPerAcre[0],
                              maxY: feasibility.targetResult.indicativeYieldPerAcre[1],
                            })}
                          </div>
                          {feasibility.targetResult.crop.sourceUrls &&
                            feasibility.targetResult.crop.sourceUrls.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#526050]">
                                <span>
                                  {t('farmer.sourcesLabel')} (
                                  {feasibility.targetResult.crop.lastCheckedAt?.slice(0, 10) || '—'}
                                  ):
                                </span>
                                {feasibility.targetResult.crop.sourceUrls.map((src, idx) => (
                                  <a
                                    key={idx}
                                    href={src.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#1B5E20] font-semibold hover:underline"
                                  >
                                    {src.title} <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            )}
                        </div>
                      ) : (
                        <Card variant="warning" padding="sm" className="text-xs text-[#1A2419]">
                          <strong>{t('guardian.cropNeedsReview')}:</strong>{' '}
                          {targetCropPolicy?.qualitativeFallbackReason ||
                            t('farmer.qualitativeFallback')}
                        </Card>
                      )}

                      {feasibility.targetResult.reasons.length > 0 && (
                        <div className="text-sm text-[#1B5E20]">
                          <strong>{t('farmer.whyItFits')}</strong>{' '}
                          {feasibility.targetResult.reasons.join(' · ')}
                        </div>
                      )}

                      {feasibility.targetResult.requiredImprovements.length > 0 && (
                        <Card variant="danger" padding="sm" className="text-sm text-[#C62828]">
                          <strong>{t('farmer.missingConditions')}</strong>
                          <ul className="list-disc pl-5 mt-1 space-y-0.5">
                            {feasibility.targetResult.requiredImprovements.map((imp, idx) => (
                              <li key={idx}>{imp}</li>
                            ))}
                          </ul>
                        </Card>
                      )}

                      {!feasibility.viable && (
                        <div className="space-y-2 pt-1">
                          <div className="text-sm font-bold text-[#1A2419]">
                            {t('farmer.honestRedirectTitle')}
                          </div>
                          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2.5">
                            {feasibility.alternatives.map((alt) => (
                              <button
                                key={alt.crop.id}
                                type="button"
                                onClick={() => setTargetCropId(alt.crop.id)}
                                className="min-h-[56px] rounded-xl border border-[#1B5E20]/40 bg-white p-3 text-left hover:border-[#1B5E20] cursor-pointer"
                              >
                                <div className="font-bold text-sm text-[#1B5E20]">
                                  {alt.crop.nameEn}
                                </div>
                                <div className="text-xs text-[#526050] mt-0.5">
                                  {t('farmer.fitScore')}:{' '}
                                  <strong className="tabular-nums">{alt.score}/100</strong> ·{' '}
                                  {t('farmer.waterNeed')}: {alt.crop.waterNeed}
                                </div>
                              </button>
                            ))}
                          </div>
                          <div className="text-xs font-semibold text-[#526050] pt-1">
                            {t('farmer.otherLandUse')}{' '}
                            {feasibility.alternateLandUses.map((u) => u.title).join(' · ')}
                          </div>
                        </div>
                      )}

                      <div className="text-xs text-[#526050]">
                        {feasibility.targetResult.dataLimitations}
                      </div>
                    </Card>
                  )}
                </Card>

                <Card className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold">{t('farmer.costTitle')}</h2>
                      <p className="text-sm text-[#526050]">{t('farmer.costSubtitle')}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DataBadge status="SAMPLE" source="ICAR / Deterministic Budget" compact />
                      <label
                        data-voice-target="farm-rain-fails-toggle"
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#F9A825] bg-[#FAF6EC] px-3.5 py-2 text-sm font-semibold cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(costInput.rainFails)}
                          onChange={(e) =>
                            setCostInput((prev) => ({ ...prev, rainFails: e.target.checked }))
                          }
                          className="h-5 w-5 accent-[#C62828]"
                        />
                        <span>{t('farmer.rainFailsToggle')}</span>
                      </label>
                    </div>
                  </div>

                  <SeedToProfitFlowSvg
                    totalCost={formatINR(profitSummary.totalCostInr)}
                    revenue={formatINR(profitSummary.scenarios.expected.revenueInr)}
                    profit={formatINR(profitSummary.scenarios.expected.profitInr)}
                    positive={profitSummary.scenarios.expected.profitInr >= 0}
                  />

                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
                    <Stat
                      label={t('farmer.totalCostLabel', { acres: profitSummary.areaAcres })}
                      value={formatINR(profitSummary.totalCostInr)}
                    />
                    <Stat
                      label={t('farmer.breakEvenPrice')}
                      value={`${formatINR(profitSummary.breakEvenPricePerQuintalInr)}${t('common.perQtl')}`}
                    />
                    <Stat
                      label={t('farmer.breakEvenYield')}
                      value={`${profitSummary.breakEvenYieldQuintalsPerAcre} ${t('common.qtl')}/${t('common.acShort')}`}
                    />
                    <Stat
                      label={t('farmer.effectiveYield')}
                      value={`${profitSummary.effectiveYieldQuintals} ${t('common.qtl')}`}
                    />
                  </div>

                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
                    <Stat
                      label={t('farmer.p10ProfitLabel')}
                      value={formatINR(profitPercentiles.p10NetPerAcreInr)}
                    />
                    <Stat
                      label={t('farmer.p50ProfitLabel')}
                      value={formatINR(profitPercentiles.p50NetPerAcreInr)}
                    />
                    <Stat
                      label={t('farmer.p90ProfitLabel')}
                      value={formatINR(profitPercentiles.p90NetPerAcreInr)}
                    />
                    <Stat
                      label={t('farmer.riskBandLabel')}
                      value={t(`enum.level.${profitPercentiles.riskBand}`, { defaultValue: profitPercentiles.riskBand.toUpperCase() })}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2.5">
                      {(
                        [
                          ['seedsInr', t('calc.categories.seeds')],
                          ['fertilisersInr', t('calc.categories.fertilisers')],
                          ['soilPrepInr', t('calc.categories.soilPrep')],
                          ['labourInr', t('calc.categories.labour')],
                          ['irrigationInr', t('calc.categories.irrigation')],
                          ['electricityFuelInr', t('calc.categories.electricityFuel')],
                          ['pestManagementInr', t('calc.categories.pestManagement')],
                          ['equipmentRentalInr', t('calc.categories.equipmentRental')],
                          ['transportInr', t('calc.categories.transport')],
                          ['packagingInr', t('calc.categories.packaging')],
                          ['storageInr', t('calc.categories.storage')],
                          ['otherInr', t('calc.categories.other')],
                        ] as const
                      ).map(([field, label]) => (
                        <Field key={field} label={`${label} (₹)`} htmlFor={`cost-${field}`}>
                          <input
                            id={`cost-${field}`}
                            type="number"
                            min="0"
                            value={costInput[field]}
                            onChange={(e) =>
                              setCostInput((prev) => ({
                                ...prev,
                                [field]: Number(e.target.value) || 0,
                              }))
                            }
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </Field>
                      ))}
                      <Field label={t('farmer.yieldLabel')} htmlFor="cost-yield">
                        <input
                          id="cost-yield"
                          type="number"
                          step="0.5"
                          value={costInput.expectedYieldQuintalsPerAcre}
                          onChange={(e) =>
                            setCostInput((prev) => ({
                              ...prev,
                              expectedYieldQuintalsPerAcre: Number(e.target.value) || 0,
                            }))
                          }
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </Field>
                      <Field label={t('farmer.expectedPriceLabel')} htmlFor="cost-price">
                        <input
                          id="cost-price"
                          type="number"
                          value={costInput.expectedPriceInr}
                          onChange={(e) =>
                            setCostInput((prev) => ({
                              ...prev,
                              expectedPriceInr: Number(e.target.value) || 0,
                            }))
                          }
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </Field>
                    </div>

                    <div data-allow-x-scroll="true" className="h-64 w-full min-w-0 overflow-hidden rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <BarChart data={scenarioChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD5" />
                          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="Revenue" name={t('calc.revenue')} fill="#1E88E5" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="Profit" name={t('calc.profit')} fill="#1B5E20" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="text-xs text-[#526050]">{profitSummary.disclaimer}</div>
                </Card>
              </div>
            )
          )}

          {ledgerTab === 'plan' && (
            !activeParcel ? (
              <EmptyState
                icon={<Sprout className="w-7 h-7" />}
                title={t('farmer.emptyPlotsTitle')}
                description={t('farmer.emptyPlotsDesc')}
                actionLabel={t('farmer.addMyPlotAction')}
                onAction={() => navigate('/farmer/farm')}
                secondaryLabel={t('farmer.findLandTitle')}
                onSecondaryAction={() => navigate('/farmer/offers')}
              />
            ) : (
              <div className="space-y-5">
                <Card className="space-y-4">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#526050]">
                    {t('farmer.topRankedCrops', {
                      soil: activeParcel.soilType,
                      water: activeParcel.waterSource,
                    })}
                  </h2>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                    {rankedCrops.slice(0, 3).map((rec) => {
                      const recPolicy = getCropDisplayPolicy(rec.crop);
                      return (
                        <Card key={rec.crop.id} padding="sm" className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <TrafficLightStatus
                              light={rec.trafficLight}
                              label={`${rec.crop.nameEn} (${rec.score}/100)`}
                            />
                            <Chip tone={recPolicy.showNumericRanges ? 'green' : 'amber'}>
                              {recPolicy.showNumericRanges
                                ? t('guardian.cropAutoChecked')
                                : t('guardian.cropNeedsReview')}
                            </Chip>
                          </div>
                          {recPolicy.showNumericRanges ? (
                            <div className="text-xs text-[#526050]">
                              {t('farmer.estCostYield', {
                                minC: formatINR(rec.indicativeCostPerAcre[0]),
                                maxC: formatINR(rec.indicativeCostPerAcre[1]),
                                minY: rec.indicativeYieldPerAcre[0],
                                maxY: rec.indicativeYieldPerAcre[1],
                              })}
                            </div>
                          ) : (
                            <div className="text-xs font-medium text-[#6D4C00]">
                              {t('farmer.qualitativeFallback')}
                            </div>
                          )}
                          <Button
                            size="compact"
                            variant="ghost"
                            onClick={() => setTargetCropId(rec.crop.id)}
                          >
                            {t('farmer.open12StageBtn')}
                          </Button>
                        </Card>
                      );
                    })}
                  </div>
                </Card>

                <Card>
                  <Cultivation12StageGrid
                    cropName={targetCropObj?.nameEn || 'Ragi'}
                    onListen={(txt) => voice.speakText(txt)}
                  />
                </Card>

                <Card className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-[#1A2419]">{t('farmer.schemesTitle')}</h3>
                      <p className="text-xs text-[#526050]">{t('farmer.schemesSubtitle')}</p>
                    </div>
                    <Button
                      size="compact"
                      variant="secondary"
                      onClick={() => navigate('/farmer/farm?tool=schemes')}
                    >
                      {t('farmer.toolSchemes')}
                    </Button>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                    {schemes
                      .filter(
                        (s) =>
                          s.state === 'All India' ||
                          s.state.toLowerCase() === (activeParcel.state || '').toLowerCase()
                      )
                      .slice(0, 4)
                      .map((s) => (
                        <Card key={s.id} variant="tint" padding="sm" className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1B5E20]">
                            <span>{s.category} · {s.state}</span>
                            <button
                              type="button"
                              onClick={() => voice.speakText(`${s.name}. ${s.eligibilitySummary}`)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1B5E20]/30 px-2 py-1 text-xs font-semibold text-[#1B5E20] cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('common.listen')}</span>
                            </button>
                          </div>
                          <div className="font-bold text-sm text-[#1A2419]">{s.name}</div>
                          <p className="text-xs text-[#526050]">{s.eligibilitySummary}</p>
                          <a
                            href={s.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5E20] hover:underline"
                          >
                            {t('farmer.officialPortal')} <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </Card>
                      ))}
                  </div>
                </Card>
              </div>
            )
          )}

          {ledgerTab === 'books' && (
            <div className="space-y-5">
              {activeParcel && (
                <Card className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold">{t('farmer.diaryTitle')}</h2>
                      <p className="text-sm text-[#526050]">{t('farmer.diarySubtitle')}</p>
                    </div>
                    {pendingSyncCount > 0 && (
                      <Button size="compact" variant="amber" onClick={syncOfflineDrafts}>
                        <RefreshCw className="w-4 h-4 shrink-0" />
                        <span>{t('farmer.syncPendingBtn', { count: pendingSyncCount })}</span>
                      </Button>
                    )}
                  </div>

                  <Card variant="tint" padding="sm" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold">{t('farmer.addEntryTitle')}</span>
                      <Button
                        size="compact"
                        variant="secondary"
                        onClick={() => voice.startListening()}
                      >
                        {t('farmer.voiceEntryBtn')}
                      </Button>
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
                      <Field label={t('farmer.categoryLabel')} htmlFor="diary-cat">
                        <select
                          id="diary-cat"
                          value={entryCategory}
                          onChange={(e) =>
                            setEntryCategory(e.target.value as typeof entryCategory)
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="expense">{t('farmer.catExpense')}</option>
                          <option value="revenue">{t('farmer.catRevenue')}</option>
                          <option value="diary">{t('farmer.catDiary')}</option>
                        </select>
                      </Field>
                      <Field label={t('farmer.titleLabel')} htmlFor="diary-title">
                        <input
                          id="diary-title"
                          type="text"
                          value={entryText}
                          onChange={(e) => setEntryText(e.target.value)}
                          placeholder={t('farmer.titlePlaceholder')}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Field label={t('farmer.amountLabel')} htmlFor="diary-amount">
                        <input
                          id="diary-amount"
                          type="number"
                          min="0"
                          value={entryAmount}
                          onChange={(e) => setEntryAmount(e.target.value)}
                          placeholder={t('farmer.amountPlaceholder')}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </Field>
                    </div>
                    <div className="flex flex-wrap gap-2 items-end">
                      <Field
                        label={t('farmer.notesLabel')}
                        htmlFor="diary-notes"
                        className="flex-1 min-w-[12rem]"
                      >
                        <input
                          id="diary-notes"
                          type="text"
                          value={entryNotes}
                          onChange={(e) => setEntryNotes(e.target.value)}
                          placeholder={t('farmer.notesPlaceholder')}
                          className={INPUT_CLASS}
                        />
                      </Field>
                      <Button
                        data-voice-target="diary-save-btn"
                        disabled={!entryText.trim()}
                        onClick={async () => {
                          const ok = await logFarmActivity({
                            parcelId: activeParcel.id,
                            category: entryCategory,
                            title: entryText.trim(),
                            amountInr: Number(entryAmount) || 0,
                            date: new Date().toISOString().slice(0, 10),
                            notes: entryNotes.trim(),
                          });
                          if (ok) {
                            setEntryText('');
                            setEntryAmount('');
                            setEntryNotes('');
                          }
                        }}
                      >
                        {t('farmer.saveEntryBtn')}
                      </Button>
                    </div>
                  </Card>

                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
                    <Stat
                      label={t('farmer.totalExpenses')}
                      value={formatINR(totalExpense)}
                      tone="red"
                    />
                    <Stat
                      label={t('farmer.totalRevenue')}
                      value={formatINR(totalRevenue)}
                      tone="green"
                    />
                    <Stat
                      label={t('farmer.netCashflow')}
                      value={formatINR(totalRevenue - totalExpense)}
                    />
                  </div>

                  <Card variant="tint" padding="sm" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-sm text-[#1A2419]">
                        <BarChart3 className="w-4 h-4 text-[#1B5E20] shrink-0" />
                        <span>{t('farmer.analyticsTitle')}</span>
                      </div>
                      <span className="text-xs text-[#526050] tabular-nums">
                        {t('farmer.costPerAcre')}:{' '}
                        <strong>
                          {formatINR(
                            activeParcel.areaAcres > 0
                              ? Math.round(totalExpense / activeParcel.areaAcres)
                              : 0
                          )}
                        </strong>{' '}
                        · {t('farmer.revenuePerAcre')}:{' '}
                        <strong>
                          {formatINR(
                            activeParcel.areaAcres > 0
                              ? Math.round(totalRevenue / activeParcel.areaAcres)
                              : 0
                          )}
                        </strong>
                      </span>
                    </div>
                    {diaryAnalyticsData.length > 0 && (
                      <div data-allow-x-scroll="true" className="h-48 w-full min-w-0 overflow-hidden rounded-xl border border-[#E2DFD5] bg-white p-2">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <BarChart data={diaryAnalyticsData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD5" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="Expense" name={t('farmer.catExpense')} fill="#C62828" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="Revenue" name={t('farmer.catRevenue')} fill="#1B5E20" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </Card>

                  <div className="divide-y divide-[#E2DFD5]">
                    {activities.map((a) => (
                      <div
                        key={a.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1A2419]">{a.title}</div>
                          <div className="text-xs text-[#526050]">
                            {a.date} · {a.category.toUpperCase()} ·{' '}
                            {a.synced ? t('common.synced') : t('common.pendingOfflineSync')}
                            {a.notes ? ` · ${a.notes}` : ''}
                          </div>
                        </div>
                        <div
                          className={`tabular-nums font-bold ${
                            a.category === 'revenue'
                              ? 'text-[#1B5E20]'
                              : a.category === 'expense'
                                ? 'text-[#C62828]'
                                : 'text-[#526050]'
                          }`}
                        >
                          {a.amountInr > 0
                            ? `${a.category === 'expense' ? '-' : '+'}${formatINR(a.amountInr)}`
                            : t('farmer.note')}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              <Card data-voice-target="market-mandi-section" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold">{t('market.title')}</h2>
                    <p className="text-sm text-[#526050]">{t('market.subtitle')}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setMandiUnit('qtl')}
                        className={`rounded-lg px-2.5 py-1 cursor-pointer ${mandiUnit === 'qtl' ? 'bg-[#1B5E20] text-white' : 'text-[#526050]'}`}
                      >
                        {t('farmer.mandiUnitQtl')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMandiUnit('kg')}
                        className={`rounded-lg px-2.5 py-1 cursor-pointer ${mandiUnit === 'kg' ? 'bg-[#1B5E20] text-white' : 'text-[#526050]'}`}
                      >
                        {t('farmer.mandiUnitKg')}
                      </button>
                    </div>
                    <DataBadge
                      status={
                        displayedMandiPrices.some((m) => !m.isDemo)
                          ? isOnline
                            ? 'LIVE'
                            : 'CACHED'
                          : 'SAMPLE'
                      }
                      source="Agmarknet / e-NAM"
                      asOf={lastDataUpdatedAt}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2.5 items-end">
                  <Field label={t('onboarding.stateLabel')}>
                    <select
                      value={mandiState}
                      onChange={(e) => {
                        setMandiState(e.target.value);
                        void handleRefreshMandi(e.target.value);
                      }}
                      className={INPUT_CLASS}
                    >
                      {LGD_LOCATIONS.map((s) => (
                        <option key={s.state} value={s.state}>
                          {s.state}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('market.filterCommodity')}>
                    <input
                      type="text"
                      value={mandiCommodityFilter}
                      onChange={(e) => setMandiCommodityFilter(e.target.value)}
                      placeholder={t('market.filterCommodityPlaceholder')}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={mandiRefreshing}
                    onClick={() => handleRefreshMandi(mandiState)}
                  >
                    <RefreshCw className={`w-4 h-4 shrink-0 ${mandiRefreshing ? 'animate-spin' : ''}`} />
                    <span>{t('market.refreshPrices')}</span>
                  </Button>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
                  {displayedMandiPrices.map((m) => {
                    const matchingRate = procurementRates.find((r) =>
                      r.crop.toLowerCase().includes(m.commodity.split(' ')[0].toLowerCase())
                    );
                    const matchingMsp = mspTable.find((msp) =>
                      m.commodity.toLowerCase().includes(msp.crop.split(' ')[0].toLowerCase()) ||
                      msp.crop.toLowerCase().includes(m.commodity.split(' ')[0].toLowerCase())
                    );
                    const mspDeltaPct =
                      matchingMsp && matchingMsp.mspInrPerQuintal > 0
                        ? Math.round(
                            ((m.modalPrice - matchingMsp.mspInrPerQuintal) /
                              matchingMsp.mspInrPerQuintal) *
                              1000
                          ) / 10
                        : null;
                    const spread = calculatePriceSpread(m.modalPrice, matchingRate?.ratePerQuintalInr);
                    return (
                      <Card key={m.id} variant="tint" padding="sm" className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-base">{m.commodity}</span>
                          <div className="flex items-center gap-1.5">
                            {mspDeltaPct !== null && (
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                                  mspDeltaPct >= 0
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {mspDeltaPct >= 0 ? `+${mspDeltaPct}%` : `${mspDeltaPct}%`} MSP
                              </span>
                            )}
                            <DataBadge
                              status={m.isDemo ? 'SAMPLE' : isOnline ? 'LIVE' : 'CACHED'}
                              source={m.market}
                              asOf={m.arrivalDate}
                              compact
                            />
                          </div>
                        </div>
                        <div className="text-xs text-[#526050] flex flex-wrap items-center justify-between gap-1">
                          <span>
                            {m.district}, {m.state}
                          </span>
                          <span className="tabular-nums">
                            {mandiUnit === 'kg'
                              ? `${formatINR(Math.round((m.minPrice / 100) * 10) / 10)}–${formatINR(Math.round((m.maxPrice / 100) * 10) / 10)}/kg`
                              : `${formatINR(m.minPrice)}–${formatINR(m.maxPrice)}${t('common.perQtl')}`}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <Card padding="sm">
                            <div className="text-xs text-[#526050]">{t('market.mandiModal')}</div>
                            <div className="tabular-nums font-bold text-[#1A2419]">
                              {mandiUnit === 'kg'
                                ? `${formatINR(Math.round((m.modalPrice / 100) * 10) / 10)}/kg`
                                : `${formatINR(m.modalPrice)}${t('common.perQtl')}`}
                            </div>
                          </Card>
                          <Card padding="sm">
                            <div className="text-xs text-[#526050]">{t('market.companyRate')}</div>
                            <div className="tabular-nums font-bold text-[#1B5E20]">
                              {matchingRate
                                ? mandiUnit === 'kg'
                                  ? `${formatINR(Math.round((matchingRate.ratePerQuintalInr / 100) * 10) / 10)}/kg`
                                  : `${formatINR(matchingRate.ratePerQuintalInr)}${t('common.perQtl')}`
                                : t('market.noActiveOffer')}
                            </div>
                          </Card>
                        </div>
                        {spread.priceSpreadInrPerQuintal !== null && (
                          <div className="text-xs text-[#526050]">
                            {t('market.grossSpread')}:{' '}
                            <strong className="tabular-nums text-[#1B5E20]">
                              +{formatINR(spread.priceSpreadInrPerQuintal)}
                              {t('common.perQtl')}
                            </strong>{' '}
                            · {matchingRate?.collectionCentre} ({spread.explanation})
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>

                {activeParcel && (
                  <div className="pt-2 border-t border-[#E2DFD5] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1A2419]">
                        {t('market.nearbyMandisTitle')}
                      </span>
                      <DataBadge
                        status={nearbyMandis.length > 0 ? 'LIVE' : 'UNAVAILABLE'}
                        source="OpenStreetMap Overpass"
                        asOf={lastDataUpdatedAt}
                        compact
                      />
                    </div>
                    {nearbyMandisLoading ? (
                      <div className="text-xs text-[#526050]">{t('common.detecting_location')}</div>
                    ) : nearbyMandis.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {nearbyMandis.map((nm) => (
                          <span
                            key={nm.id}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] px-3 py-1.5 text-xs font-medium text-[#1A2419]"
                          >
                            <span className="font-semibold">{nm.name}</span>
                            <span className="text-[#526050]">({nm.type})</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-[#526050]">{t('market.noNearbyMandis')}</div>
                    )}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
                  <Bell className="w-5 h-5 text-[#1B5E20] shrink-0" />
                  <span>{t('market.alertsTitle')}</span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3 items-end">
                  <Field label={t('market.alertCommodityLabel')} htmlFor="alert-commodity">
                    <select
                      id="alert-commodity"
                      value={alertCommodity}
                      onChange={(e) => setAlertCommodity(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {mandiPrices.map((m) => (
                        <option key={m.id} value={m.commodity}>
                          {m.commodity} ({m.market})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('market.alertTargetLabel')} htmlFor="alert-price">
                    <input
                      id="alert-price"
                      type="number"
                      value={alertTargetPrice}
                      onChange={(e) => setAlertTargetPrice(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </Field>
                  <Button
                    onClick={() =>
                      addMandiAlert(alertCommodity, Number(alertTargetPrice) || 4000)
                    }
                  >
                    {t('market.setAlertBtn')}
                  </Button>
                </div>
                {mandiAlerts.length === 0 ? (
                  <p className="text-xs text-[#526050]">{t('market.noAlerts')}</p>
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-2.5">
                    {mandiAlerts.map((al) => {
                      const snap = mandiPrices.find((m) =>
                        m.commodity.toLowerCase().includes(al.commodity.split(' ')[0].toLowerCase())
                      );
                      const triggered = snap ? snap.modalPrice >= al.targetPriceInr : false;
                      return (
                        <Card
                          key={al.id}
                          variant={triggered ? 'highlight' : 'tint'}
                          padding="sm"
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[#1A2419]">{al.commodity}</div>
                            <div className="text-[#526050] tabular-nums">
                              {formatINR(al.targetPriceInr)}
                              {t('common.perQtl')}
                              {snap ? ` · ${t('market.mandiModal')}: ${formatINR(snap.modalPrice)}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Chip tone={triggered ? 'green' : 'neutral'}>
                              {triggered ? t('market.alertTriggered') : t('market.alertWatching')}
                            </Chip>
                            <button
                              type="button"
                              aria-label={t('common.dismiss')}
                              onClick={() => removeMandiAlert(al.id)}
                              className="p-1.5 text-[#C62828] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-bold">{t('market.sellTitle')}</h2>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 items-end">
                  <Field label={t('market.cropLabel')} htmlFor="sell-crop">
                    <input
                      id="sell-crop"
                      value={listingCrop}
                      onChange={(e) => setListingCrop(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label={t('market.varietyLabel')} htmlFor="sell-variety">
                    <input
                      id="sell-variety"
                      value={listingVariety}
                      onChange={(e) => setListingVariety(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </Field>
                  <Field label={t('market.qtyLabel')} htmlFor="sell-qty">
                    <input
                      id="sell-qty"
                      type="number"
                      value={listingQty}
                      onChange={(e) => setListingQty(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </Field>
                  <Field label={t('market.askPriceLabel')} htmlFor="sell-price">
                    <input
                      id="sell-price"
                      type="number"
                      value={listingPrice}
                      onChange={(e) => setListingPrice(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </Field>
                  <Button
                    data-voice-target="market-post-lot-btn"
                    onClick={() =>
                      createProduceListing({
                        crop: listingCrop,
                        variety: listingVariety,
                        quantityQuintals: Number(listingQty) || 5,
                        grade: listingGrade,
                        harvestDate: new Date().toISOString().slice(0, 10),
                        district: activeParcel?.district || user?.district || 'Mandya',
                        state: activeParcel?.state || user?.state || 'Karnataka',
                        askPriceInrPerQuintal: Number(listingPrice) || 4000,
                        pickupOrDelivery: 'both',
                        certifications: ['Farmer declared quality'],
                      })
                    }
                  >
                    {t('market.postLot')}
                  </Button>
                </div>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
                  {produceListings.map((lot) => (
                    <Card key={lot.id} variant="tint" padding="sm" className="text-sm space-y-1.5">
                      <div className="flex flex-wrap justify-between gap-2 font-bold">
                        <span>
                          {lot.crop} ({lot.variety})
                        </span>
                        <span className="tabular-nums text-[#1B5E20]">
                          {formatINR(lot.askPriceInrPerQuintal)}
                          {t('common.perQtl')}
                        </span>
                      </div>
                      <div className="text-xs text-[#526050]">
                        {lot.quantityQuintals} {t('common.quintals')} · {t('common.grade')} {lot.grade} ·{' '}
                        {lot.district}, {lot.state} · {lot.sellerName}
                      </div>
                      {lot.moderationStatus && lot.moderationStatus !== 'visible' && (
                        <Chip tone="red">{lot.moderationStatus}</Chip>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            submitContentReport(
                              'produce_listing',
                              lot.id,
                              'Suspicious produce lot or off-platform payment'
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs underline text-[#C62828] cursor-pointer"
                        >
                          <Flag className="w-3 h-3 shrink-0" />
                          <span>{t('market.reportLotBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setWhyTarget({
                              targetType: 'produce_listing',
                              targetId: lot.id,
                              targetLabel: lot.crop,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs underline text-[#526050] cursor-pointer"
                        >
                          <HelpCircle className="w-3 h-3 shrink-0" />
                          <span>{t('guardian.whyDecidedShort')}</span>
                        </button>
                      </div>
                    </Card>
                  ))}
                </div>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card className="space-y-3">
                  <h2 className="text-lg font-bold">{t('market.buyerOffersTitle')}</h2>
                  {buyerOffers.length === 0 ? (
                    <p className="text-xs text-[#526050]">{t('market.noBuyerOffers')}</p>
                  ) : (
                    buyerOffers.map((off) => (
                      <Card key={off.id} variant="tint" padding="sm" className="space-y-2 text-xs">
                        <div className="flex flex-wrap justify-between gap-2 font-bold text-sm">
                          <span>
                            {off.crop} · {off.quantityQuintals} {t('common.qtl')} ·{' '}
                            {formatINR(off.offerPriceInrPerQuintal)}
                            {t('common.perQtl')}
                          </span>
                          <Chip
                            tone={
                              off.status === 'accepted'
                                ? 'green'
                                : off.status === 'rejected'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {off.status}
                          </Chip>
                        </div>
                        <div className="text-[#526050]">
                          {t('market.buyerLabel')}: {off.buyerLabel} · {off.note}
                        </div>
                        {off.status === 'pending' && (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="compact"
                              onClick={() => respondBuyerOffer(off.id, 'accepted')}
                            >
                              {t('market.acceptOfferBtn')}
                            </Button>
                            <Button
                              size="compact"
                              variant="danger"
                              onClick={() => respondBuyerOffer(off.id, 'rejected')}
                            >
                              {t('market.rejectOfferBtn')}
                            </Button>
                          </div>
                        )}
                      </Card>
                    ))
                  )}
                </Card>

                <Card className="space-y-3">
                  <h2 className="text-lg font-bold">{t('market.openRequestsTitle')}</h2>
                  {procurementRequests.length === 0 ? (
                    <p className="text-xs text-[#526050]">{t('market.noOpenRequests')}</p>
                  ) : (
                    procurementRequests.map((req) => (
                      <Card key={req.id} variant="tint" padding="sm" className="space-y-1 text-xs">
                        <div className="flex flex-wrap justify-between gap-2 font-bold text-sm">
                          <span>
                            {req.crop} · {req.quantityQuintals} {t('common.qtl')}
                          </span>
                          <span className="tabular-nums text-[#1B5E20]">
                            {formatINR(req.targetRateInrPerQuintal)}
                            {t('common.perQtl')}
                          </span>
                        </div>
                        <div className="text-[#526050]">
                          {req.companyName} · {req.district} · {t('market.deliveryWindow')}:{' '}
                          {req.deliveryWindow}
                        </div>
                      </Card>
                    ))
                  )}
                </Card>
              </div>

              <Card className="space-y-3">
                <h2 className="text-lg font-bold">{t('market.ordersTitle')}</h2>
                {orders.map((ord) => (
                  <Card key={ord.id} variant="tint" padding="sm" className="space-y-2 text-sm">
                    <div className="flex flex-wrap justify-between gap-2 font-bold">
                      <span>
                        {ord.crop} · {ord.quantityQuintals} {t('common.qtl')} ·{' '}
                        {formatINR(ord.totalAmountInr)}
                      </span>
                      <Chip tone="green">{t(`enum.orderState.${ord.status}`, { defaultValue: ord.status.replace(/_/g, ' ') })}</Chip>
                    </div>
                    <div className="text-xs text-[#526050]">
                      {t('market.buyerLabel')}: {ord.buyerLabel} · {t('market.refLabel')}:{' '}
                      {ord.paymentReference || t('common.pending')} · {t('market.buyerConfirmed')}:{' '}
                      {ord.buyerPaymentConfirmed ? t('common.yesWord') : t('common.noWord')} ·{' '}
                      {t('market.sellerConfirmed')}:{' '}
                      {ord.sellerPaymentConfirmed ? t('common.yesWord') : t('common.noWord')}
                    </div>
                    {!ord.sellerPaymentConfirmed && (
                      <Button
                        size="compact"
                        data-voice-target="market-confirm-payment-btn"
                        onClick={() =>
                          advanceProduceOrder(ord.id, 'payment_confirmed', {
                            sellerPaymentConfirmed: true,
                          })
                        }
                      >
                        {t('market.confirmPaymentBtn')}
                      </Button>
                    )}
                  </Card>
                ))}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Lease out part of this land Explainer Sheet */}
      <Sheet
        open={leaseSheetOpen}
        onClose={() => setLeaseSheetOpen(false)}
        title={t('farmer.leaseSheetTitle')}
        subtitle={t('farmer.leaseSheetSubtitle')}
      >
        <div className="space-y-4">
          <Card variant="tint" padding="sm" className="text-sm text-[#1A2419] space-y-2 leading-relaxed">
            <p>
              <strong>{t('farmer.leaseHowItWorks')}</strong>
            </p>
            <p>{t('farmer.leaseStep1')}</p>
            <p>{t('farmer.leaseStep2')}</p>
            <p>{t('farmer.leaseStep3')}</p>
          </Card>
          {activeParcel && (
            <Field
              label={t('farmer.leaseAcresLabel', { max: activeParcel.areaAcres })}
              htmlFor="lease-acres-input"
            >
              <input
                id="lease-acres-input"
                type="number"
                min="0.25"
                max={activeParcel.areaAcres}
                step="0.25"
                value={leasedAcresInput}
                onChange={(e) => setLeasedAcresInput(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={leaseBusy || !activeParcel}
              onClick={async () => {
                if (!activeParcel) return;
                setLeaseBusy(true);
                const acres = Math.min(
                  activeParcel.areaAcres,
                  Math.max(0.25, Number(leasedAcresInput) || 1)
                );
                const ok = await leaseOutParcelToOwnerMode(activeParcel.id, acres);
                setLeaseBusy(false);
                if (ok) setLeaseSheetOpen(false);
              }}
            >
              {leaseBusy ? t('farmer.switching') : t('farmer.enableLandownerBtn')}
            </Button>
            <Button variant="secondary" onClick={() => setLeaseSheetOpen(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </Sheet>
      {whyTarget && (
        <TransparencyAppealSheet
          open={Boolean(whyTarget)}
          onClose={() => setWhyTarget(null)}
          targetType={whyTarget.targetType}
          targetId={whyTarget.targetId}
          targetLabel={whyTarget.targetLabel}
        />
      )}
    </div>
  );
};
