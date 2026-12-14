import React, { Suspense, lazy } from 'react';
import { FileCheck2, Home, Landmark, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { Card, RoleHeader, Screen } from '../../shared';

const LandownerWorkspace = lazy(() =>
  import('../../components/landowner/LandownerWorkspace').then((m) => ({
    default: m.LandownerWorkspace,
  }))
);
const ProfilePrivacyPanel = lazy(() =>
  import('../../components/common/ProfilePrivacyPanel').then((m) => ({
    default: m.ProfilePrivacyPanel,
  }))
);

export const LandownerShell: React.FC = () => {
  const { t } = useTranslation();
  const { parsedRoute, navigate } = useApp();

  const section = (
    ['home', 'land', 'offers', 'me'].includes(parsedRoute.section)
      ? parsedRoute.section
      : 'home'
  ) as 'home' | 'land' | 'offers' | 'me';

  const fallback = (
    <Screen>
      <Card className="p-6 text-center text-sm text-[#526050]">{t('common.loading')}</Card>
    </Screen>
  );

  return (
    <div
      data-role-shell="landowner"
      className="min-h-screen overflow-x-hidden bg-[#F4FAFA] text-[#1A2419] flex flex-col"
    >
      <RoleHeader roleTheme="landowner" />

      <div className="mx-auto w-full max-w-7xl px-3 sm:px-5 pt-4 flex-1">
        <main className="min-w-0">
          <Suspense fallback={fallback}>
            {section === 'me' ? (
              <Screen>
                <ProfilePrivacyPanel />
              </Screen>
            ) : (
              <Screen>
                <LandownerWorkspace />
              </Screen>
            )}
          </Suspense>
        </main>
      </div>

      {/* Landowner 4-Tab Bottom Bar (Minimal & Passive-Farmer Focused) */}
      <nav
        aria-label={t('shell.landownerNavAria')}
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#0F5C5C]/20 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto max-w-2xl grid grid-cols-4">
          {(
            [
              { id: 'home', path: '/landowner/home', label: t('navHome'), icon: Home },
              { id: 'land', path: '/landowner/land', label: t('navMyLand'), icon: Landmark },
              {
                id: 'offers',
                path: '/landowner/offers',
                label: t('navOffersShort', { defaultValue: 'Offers' }),
                icon: FileCheck2,
              },
              { id: 'me', path: '/landowner/me', label: t('navMe'), icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-voice-target={`nav-owner-${tab.id}`}
                onClick={() => navigate(tab.path)}
                className={`min-h-[56px] px-1 py-1.5 flex flex-col items-center justify-center text-[11px] font-semibold leading-tight text-center cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0F5C5C] bg-[#0F5C5C]/10 border-t-2 border-[#0F5C5C]'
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
