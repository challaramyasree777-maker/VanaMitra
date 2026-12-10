import React, { useState } from 'react';
import { Plus, Satellite, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../../context/AppContext';
import { Button, Card, Field, INPUT_CLASS } from '../ui';

export const Phase3Modules: React.FC<{ parcelId: string }> = ({ parcelId }) => {
  const { t } = useTranslation();
  const {
    satelliteObs,
    refreshSatelliteNdvi,
    fpoGroups,
    registerFpoGroup,
  } = useApp();

  const obs = satelliteObs[parcelId] || Object.values(satelliteObs)[0];

  const [fpoName, setFpoName] = useState('');
  const [fpoReg, setFpoReg] = useState('');
  const [fpoDistrict] = useState('Mandya');

  return (
    <div className="space-y-5 min-w-0">
      {/* 1. Sentinel-2 NDVI Monitoring */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-bold text-lg text-[#1A2419]">
              <Satellite className="w-5 h-5 text-[#1B5E20] shrink-0" />
              <span>{t('phase3.satelliteTitle')}</span>
            </div>
            <p className="text-xs text-[#526050]">
              {t('phase3.satelliteMeta', {
                date: obs?.observedAt || '—',
                cloud: obs?.cloudCoverPct ?? '—',
                confidence: obs?.confidence || t('phase3.unavailable'),
              })}{' '}
              {obs?.isDemo ? `· ${t('common.demoData')}` : ''}
            </p>
          </div>
          <Button size="compact" variant="secondary" onClick={() => refreshSatelliteNdvi(parcelId)}>
            {t('phase3.loadNdviBtn')}
          </Button>
        </div>

        {obs?.ndviSeries && obs.ndviSeries.length > 0 ? (
          <div className="h-52 w-full min-w-0 rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={obs.ndviSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD5" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="ndvi" stroke="#1B5E20" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Card variant="tint" padding="sm" className="text-sm text-[#526050]">
            {t('phase3.ndviUnavailableNote')}
          </Card>
        )}

        <Card variant="tint" padding="sm" className="text-xs text-[#6D4C41]">
          <strong>{t('phase3.limitationPrefix')}</strong>{' '}
          {obs?.statusNote || t('phase3.ndviLimitationFallback')}
        </Card>
      </Card>

      {/* 2. FPO Collective Groups */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 font-bold text-lg">
          <Users className="w-5 h-5 text-[#1B5E20] shrink-0" />
          <span>{t('phase3.fpoTitle')}</span>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3 items-end">
          <Field label={t('phase3.fpoNameLabel')} htmlFor="fpo-name">
            <input
              id="fpo-name"
              value={fpoName}
              onChange={(e) => setFpoName(e.target.value)}
              placeholder={t('phase3.fpoNameLabel')}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label={t('phase3.fpoRegLabel')} htmlFor="fpo-reg">
            <input
              id="fpo-reg"
              value={fpoReg}
              onChange={(e) => setFpoReg(e.target.value)}
              placeholder={t('phase3.fpoRegLabel')}
              className={INPUT_CLASS}
            />
          </Field>
          <Button
            size="compact"
            disabled={!fpoName.trim()}
            onClick={async () => {
              await registerFpoGroup({
                name: fpoName.trim(),
                registrationNumber: fpoReg.trim() || 'FPO-REG-NEW',
                district: fpoDistrict,
                state: 'Karnataka',
                memberCount: 25,
                focusCrops: ['Ragi', 'Tur'],
                collectiveListingCount: 0,
              });
              setFpoName('');
              setFpoReg('');
            }}
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t('phase3.registerFpoBtn')}</span>
          </Button>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
          {fpoGroups.map((f) => (
            <Card key={f.id} variant="tint" padding="sm" className="text-sm space-y-1">
              <div className="font-bold">{f.name}</div>
              <div className="text-xs text-[#526050]">
                {t('phase3.fpoCardSummary', {
                  reg: f.registrationNumber,
                  district: f.district,
                  state: f.state,
                  members: f.memberCount,
                  lots: f.collectiveListingCount,
                })}
              </div>
            </Card>
          ))}
        </div>
      </Card>
    </div>
  );
};
