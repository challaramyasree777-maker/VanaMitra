import React from 'react';
import { Database, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import manifestData from '../../data/manifest.json';

interface DataSourcesPanelProps {
  open: boolean;
  onClose: () => void;
}

const LIVE_CONNECTORS = [
  { name: 'Open-Meteo Forecast API', purpose: '48h hourly & 7d daily parcel weather', license: 'CC BY 4.0', fallback: 'LIVE -> CACHED -> UNAVAILABLE' },
  { name: 'Agmarknet / data.gov.in', purpose: 'Daily mandi modal/min/max prices', license: 'GODL India', fallback: 'LIVE -> CACHED -> SAMPLE' },
  { name: 'ISRIC SoilGrids v2.0 (250m)', purpose: 'Regional soil pH, clay/sand/silt, organic carbon', license: 'CC BY 4.0', fallback: 'LIVE -> CACHED -> UNAVAILABLE' },
  { name: 'Copernicus Data Space (Sentinel-2 L2A)', purpose: '10m parcel NDVI & SCL cloud mask', license: 'Copernicus Open', fallback: 'LIVE -> CACHED -> UNAVAILABLE' },
  { name: 'OpenStreetMap / Nominatim / Leaflet', purpose: 'Parcel boundaries & nearby markets/soil labs', license: 'ODbL 1.0', fallback: 'LIVE -> CACHED' },
];

export const DataSourcesPanel: React.FC<DataSourcesPanelProps> = ({ open, onClose }) => {
  const { t } = useTranslation();
  if (!open) return null;

  const datasets = Array.isArray((manifestData as { datasets?: unknown[] }).datasets)
    ? (manifestData as { datasets: Array<{ id: string; ref?: string; title?: string; license?: string; status?: string }> }).datasets
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FAF6EC] border border-[#E2DFD5] shadow-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#1A2419] flex items-center gap-2">
              <Database className="w-5 h-5 text-[#1B5E20]" />
              {t('sources.title')}
            </h2>
            <p className="text-xs sm:text-sm text-[#526050] mt-1">{t('sources.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="min-h-[44px] min-w-[44px] rounded-full border border-[#E2DFD5] bg-white flex items-center justify-center text-[#1A2419] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <section className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A2419]">{t('sources.liveApisTitle')}</h3>
          <div className="space-y-2">
            {LIVE_CONNECTORS.map((c) => (
              <div key={c.name} className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC]/60 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1A2419]">{c.name}</div>
                  <div className="text-[11px] text-[#526050]">{c.purpose}</div>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#1B5E20]">
                    {c.license}
                  </span>
                  <div className="text-[10px] text-[#526050] mt-0.5">{c.fallback}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E2DFD5] bg-white p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A2419]">{t('sources.kaggleDatasetsTitle')}</h3>
          <div className="space-y-2">
            {datasets.map((ds) => (
              <div key={ds.id} className="rounded-xl border border-[#E2DFD5] bg-[#FAF6EC]/60 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1A2419] flex items-center gap-1.5">
                    <span>{ds.title || ds.id}</span>
                    {ds.ref && <ExternalLink className="w-3 h-3 text-[#526050]" />}
                  </div>
                  <div className="text-[11px] text-[#526050]">{ds.ref || ds.id}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[10px] font-bold text-[#1B5E20]">
                    {ds.license || 'Open'}
                  </span>
                  <span className="rounded-full bg-[#FFF8E1] px-2 py-0.5 text-[10px] font-bold text-[#9A6700]">
                    {ds.status || 'RECORDED'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#F9A825]/60 bg-[#FFF8E1]/60 p-4 space-y-1.5">
          <h3 className="text-sm font-bold text-[#1A2419] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#9A6700]" />
            {t('sources.mlStatusTitle')}
          </h3>
          <p className="text-xs text-[#526050] leading-relaxed">{t('sources.mlNotTrained')}</p>
        </section>
      </div>
    </div>
  );
};

