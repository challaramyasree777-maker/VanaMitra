import React, { Suspense, lazy } from 'react';
import { BookOpen, Compass, Home, Sprout, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { Card, RoleHeader, Screen } from '../../shared';

const FarmerWorkspace = lazy(() =>
  import('../../components/farmer/FarmerWorkspace').then((m) => ({ default: m.FarmerWorkspace }))
);
const LandSeekerPanel = lazy(() =>
  import('../../components/farmer/LandSeekerPanel').then((m) => ({ default: m.LandSeekerPanel }))
);
const ProfilePrivacyPanel = lazy(() =>
  import('../../components/common/ProfilePrivacyPanel').then((m) => ({ default: m.ProfilePrivacyPanel }))
);

export const FarmerShell: React.FC = () => {
  const { t } = useTranslation();
  const { parsedRoute, navigate } = useApp();

  const section = (
    ['home', 'farm', 'ledger', 'offers', 'me'].includes(parsedRoute.section)
      ? parsedRoute.section
      : 'home'
  ) as 'home' | 'farm' | 'ledger' | 'offers' | 'me';

  const fallback = (
    <Screen>
      <Card className="p-6 text-center text-sm text-[#526050]">{t('common.loading')}</Card>
    </Screen>
  );

  return (
    <div data-role-shell="farmer" className="min-h-screen overflow-x-hidden bg-[#F5F9F4] text-[#1A2419] flex flex-col">
      <RoleHeader roleTheme="farmer" />

      <div className="mx-auto w-full max-w-7xl px-3 sm:px-5 pt-4 flex-1">
        <main className="min-w-0">
          <Suspense fallback={fallback}>
            {section === 'me' ? (
              <Screen>
                <ProfilePrivacyPanel />
              </Screen>
            ) : section === 'offers' ? (
              <Screen>
                <LandSeekerPanel />
              </Screen>
            ) : (
              <Screen>
                <FarmerWorkspace />
              </Screen>
            )}
          </Suspense>
        </main>
      </div>

      {/* Farmer 5-Tab Bottom Bar */}
      <nav
        aria-label={t('shell.farmerNavAria')}
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#1B5E20]/20 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto max-w-2xl grid grid-cols-5">
          {(
            [
              { id: 'home', path: '/farmer/home', label: t('navHome'), icon: Home },
              { id: 'farm', path: '/farmer/farm', label: t('navMyFarm'), icon: Sprout },
              {
                id: 'ledger',
                path: '/farmer/ledger',
                label: t('navLedger', { defaultValue: 'Ledger' }),
                icon: BookOpen,
              },
              {
                id: 'offers',
                path: '/farmer/offers',
                label: t('navLandOffers', { defaultValue: 'Land Offers' }),
                icon: Compass,
              },
              { id: 'me', path: '/farmer/me', label: t('navMe'), icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-voice-target={`nav-farmer-${tab.id}`}
                onClick={() => navigate(tab.path)}
                className={`min-h-[56px] px-1 py-1.5 flex flex-col items-center justify-center text-[11px] font-semibold leading-tight text-center cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#1B5E20] bg-[#1B5E20]/10 border-t-2 border-[#1B5E20]'
                    : 'text-[#526050]'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
