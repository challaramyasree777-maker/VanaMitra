import React, { useState } from 'react';
import { Building2, Check, Landmark, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppMode } from '../domain/types';
import { useApp } from '../context/AppContext';
import { Button, Card, Chip, Sheet } from '../components/ui';

const ROLE_CARDS: Array<{
  mode: AppMode;
  labelKey: string;
  summaryKey: string;
  accentHex: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: 'farmer',
    labelKey: 'modeFarmer',
    summaryKey: 'shell.summaryFarmer',
    accentHex: '#1B5E20',
    icon: Sprout,
  },
  {
    mode: 'landowner',
    labelKey: 'modeLandowner',
    summaryKey: 'shell.summaryLandowner',
    accentHex: '#0F5C5C',
    icon: Landmark,
  },
  {
    mode: 'company',
    labelKey: 'modeCompany',
    summaryKey: 'shell.summaryCompany',
    accentHex: '#1E3A5F',
    icon: Building2,
  },
];

export const SwitchRoleModal: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    activeMode,
    modeSheetOpen,
    setModeSheetOpen,
    switchMode,
    companyVerification,
  } = useApp();
  const [busyMode, setBusyMode] = useState<AppMode | null>(null);

  if (!user) return null;

  const handleSelect = async (mode: AppMode) => {
    setBusyMode(mode);
    await switchMode(mode);
    setBusyMode(null);
    setModeSheetOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  return (
    <Sheet
      open={modeSheetOpen}
      onClose={() => setModeSheetOpen(false)}
      title={t('switchRole.title', { defaultValue: 'Switch role' })}
      subtitle={t('shell.modeSwitcherSubtitle')}
    >
      <div className="space-y-3">
        {ROLE_CARDS.map((card) => {
          const Icon = card.icon;
          const owned = user.modes.includes(card.mode);
          const isActive = activeMode === card.mode;
          const isCompanyUnchecked =
            card.mode === 'company' && !companyVerification.verified;

          return (
            <Card
              key={card.mode}
              variant={isActive ? 'highlight' : 'default'}
              padding="sm"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white shrink-0"
                    style={{ backgroundColor: card.accentHex }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-base font-bold text-[#1A2419]">
                    {t(card.labelKey)}
                  </span>
                  {isActive && (
                    <Chip tone="green">
                      <Check className="w-3.5 h-3.5 shrink-0" /> {t('common.active')}
                    </Chip>
                  )}
                  {isCompanyUnchecked && (
                    <Chip tone="amber">
                      {t('company.unverifiedShort', { defaultValue: 'Unverified' })}
                    </Chip>
                  )}
                </div>
                <p className="text-xs text-[#526050]">{t(card.summaryKey)}</p>
              </div>
              <Button
                size="compact"
                variant={isActive ? 'primary' : owned ? 'secondary' : 'ghost'}
                disabled={busyMode === card.mode}
                onClick={() => handleSelect(card.mode)}
              >
                {busyMode === card.mode
                  ? t('shell.opening')
                  : isActive
                    ? t('common.open')
                    : owned
                      ? t('common.switch')
                      : t('common.addMode')}
              </Button>
            </Card>
          );
        })}
        <p className="text-xs text-[#526050]">
          {t('addAnotherMode')}: {t('shell.addAnotherModeNote')}
        </p>
      </div>
    </Sheet>
  );
};
