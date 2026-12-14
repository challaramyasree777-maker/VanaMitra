import React, { useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Volume2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TrafficLight } from '../../domain/types';

export const TrafficLightStatus: React.FC<{
  light: TrafficLight;
  label: string;
}> = ({ light, label }) => {
  if (light === 'green') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B5E20] min-w-0">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (light === 'amber') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#9A6700] min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C62828] min-w-0">
      <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const SoilLayersSvg: React.FC<{ soilClass?: string }> = ({ soilClass = 'Red Sandy Loam' }) => {
  const { t } = useTranslation();
  return (
    <svg
      viewBox="0 0 320 145"
      className="w-full h-36 rounded-xl border border-[#E2DFD5] bg-[#FAF6EC]"
      role="img"
      aria-label={t('visuals.soilLayersAria', { soil: soilClass })}
    >
      <rect x="0" y="0" width="320" height="32" fill="#E6F4EA" />
      <path d="M55 32 Q62 10 72 32 M135 32 Q144 6 154 32 M225 32 Q235 12 246 32" stroke="#1B5E20" strokeWidth="3" fill="none" />
      <rect x="0" y="32" width="320" height="34" fill="#8D6E63" />
      <text x="12" y="53" fill="#FFFFFF" fontSize="11" fontWeight="600">{t('visuals.topsoil')}</text>
      <rect x="0" y="66" width="320" height="38" fill="#6D4C41" />
      <text x="12" y="89" fill="#FAF6EC" fontSize="11" fontWeight="600">{t('visuals.subsoil')}</text>
      <rect x="0" y="104" width="320" height="41" fill="#4E342E" />
      <text x="12" y="128" fill="#E2DFD5" fontSize="11" fontWeight="600">{t('visuals.parentLayer')}</text>
    </svg>
  );
};

export const SeedToProfitFlowSvg: React.FC<{
  totalCost: string;
  revenue: string;
  profit: string;
  positive: boolean;
}> = ({ totalCost, revenue, profit, positive }) => {
  const { t } = useTranslation();
  const stageLabels = [
    t('visuals.stageSeed'),
    t('visuals.stageWater'),
    t('visuals.stageFertiliser'),
    t('visuals.stageLabour'),
    t('visuals.stageEquipment'),
    t('visuals.stageTime'),
  ];
  return (
    <div className="min-w-0 rounded-xl border border-[#E2DFD5] bg-white p-3 sm:p-4 space-y-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center text-xs">
        {stageLabels.map((step) => (
          <div
            key={step}
            className="min-w-0 rounded-lg bg-[#FAF6EC] px-2 py-2 border border-[#E2DFD5] font-medium text-[#1A2419]"
          >
            {step}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 text-center text-xs">
        <div className="min-w-0 rounded-lg bg-[#6D4C41] px-2.5 py-2 text-white">
          <div className="text-[11px] opacity-85">{t('visuals.totalCost')}</div>
          <div className="tabular-nums font-bold">{totalCost}</div>
        </div>
        <div className="min-w-0 rounded-lg bg-[#1565C0] px-2.5 py-2 text-white">
          <div className="text-[11px] opacity-95">{t('visuals.estRevenue')}</div>
          <div className="tabular-nums font-bold">{revenue}</div>
        </div>
        <div className={`min-w-0 rounded-lg px-2.5 py-2 text-white ${positive ? 'bg-[#1B5E20]' : 'bg-[#C62828]'}`}>
          <div className="text-[11px] opacity-85">{t('visuals.estProfit')}</div>
          <div className="tabular-nums font-bold">{profit}</div>
        </div>
      </div>
    </div>
  );
};

interface StageConfig {
  stage: number;
  offsetStart?: number;
  offsetEnd?: number;
}

const STAGE_OFFSETS: StageConfig[] = [
  { stage: 1, offsetStart: -14, offsetEnd: -7 },
  { stage: 2, offsetStart: -7, offsetEnd: -2 },
  { stage: 3, offsetStart: -3 },
  { stage: 4, offsetStart: 0 },
  { stage: 5, offsetStart: 4, offsetEnd: 10 },
  { stage: 6, offsetStart: 20, offsetEnd: 30 },
  { stage: 7, offsetStart: 35, offsetEnd: 65 },
  { stage: 8 },
  { stage: 9 },
  { stage: 10, offsetStart: 95, offsetEnd: 105 },
  { stage: 11, offsetStart: 105, offsetEnd: 115 },
  { stage: 12, offsetStart: 116, offsetEnd: 125 },
];

export const TWELVE_STAGES = STAGE_OFFSETS.map((s) => ({
  stage: s.stage,
  titleKey: `visuals.stages.s${s.stage}Title`,
  timingKey: `visuals.stages.s${s.stage}Timing`,
  costKey: `visuals.stages.s${s.stage}Cost`,
  precautionKey: `visuals.stages.s${s.stage}Precaution`,
  offsetStart: s.offsetStart,
  offsetEnd: s.offsetEnd,
}));

function formatStageCalendarRange(sowingIso: string, start?: number, end?: number): string | null {
  if (!sowingIso || start === undefined) return null;
  const base = new Date(`${sowingIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  const fmt = (offset: number) => {
    const d = new Date(base);
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  };
  return end !== undefined ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
}

export const Cultivation12StageGrid: React.FC<{
  cropName: string;
  onListen: (text: string) => void;
}> = ({ cropName, onListen }) => {
  const { t } = useTranslation();
  const [sowingDate, setSowingDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="space-y-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-[#1A2419]">
            {t('visuals.guideTitle', { crop: cropName })}
          </h3>
          <p className="text-sm text-[#526050]">{t('visuals.guideDesc')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2DFD5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A2419]">
            <Calendar className="w-4 h-4 shrink-0 text-[#1B5E20]" />
            <span>{t('visuals.sowingDateLabel', { defaultValue: 'Sowing date' })}</span>
            <input
              type="date"
              value={sowingDate}
              onChange={(e) => setSowingDate(e.target.value)}
              className="rounded border border-[#E2DFD5] px-2 py-1 text-xs font-mono-num"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              onListen(
                TWELVE_STAGES.slice(0, 6)
                  .map(
                    (s) =>
                      `${t('visuals.stagePrefix', { num: s.stage })} ${t(s.titleKey)}: ${t(s.precautionKey)}`
                  )
                  .join('. ')
              )
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1B5E20] px-4 py-2 text-sm font-semibold text-[#1B5E20] hover:bg-[#1B5E20]/5 whitespace-normal text-left cursor-pointer"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>{t('visuals.listenKeyStages')}</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
        {TWELVE_STAGES.map((st) => {
          const title = t(st.titleKey);
          const timing = t(st.timingKey);
          const cost = t(st.costKey);
          const precaution = t(st.precautionKey);
          const calendarRange = formatStageCalendarRange(sowingDate, st.offsetStart, st.offsetEnd);
          return (
            <div
              key={st.stage}
              className="min-w-0 rounded-xl border border-[#E2DFD5] bg-white p-3.5 flex flex-col justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#526050]">
                  <span className="tabular-nums font-semibold text-[#1B5E20]">
                    {t('visuals.stagePrefix', { num: st.stage })}
                  </span>
                  <span>{timing}</span>
                </div>
                {calendarRange && (
                  <div className="text-[11px] font-medium text-[#1565C0] mt-0.5 tabular-nums">
                    {calendarRange}
                  </div>
                )}
                <div className="mt-1 font-semibold text-[#1A2419]">{title}</div>
                <p className="mt-1 text-sm text-[#526050]">{precaution}</p>
              </div>
              <div className="pt-2 border-t border-[#E2DFD5]/70 flex items-center justify-between gap-2 text-xs">
                <span className="tabular-nums font-medium text-[#6D4C41]">
                  {t('visuals.estPrefix')} {cost}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onListen(`${t('visuals.stagePrefix', { num: st.stage })}, ${title}. ${precaution}`)
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 text-[#1B5E20] font-medium hover:underline cursor-pointer"
                  aria-label={t('visuals.listenStageAria', { num: st.stage, title })}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" /> {t('common.listen')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

