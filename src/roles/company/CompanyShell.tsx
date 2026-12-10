import React, { Suspense, lazy } from 'react';
import { Building2, Compass, FileCheck2, Home, ShoppingBasket } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { Card, Chip, RoleHeader, Screen } from '../../shared';

const CompanyPortal = lazy(() =>
  import('../../components/company/CompanyPortal').then((m) => ({ default: m.CompanyPortal }))
);

export const CompanyShell: React.FC = () => {
  const { t } = useTranslation();
  const { parsedRoute, navigate, companyVerification } = useApp();

  const section = (
    ['home', 'find-land', 'offers', 'orders', 'profile'].includes(parsedRoute.section)
      ? parsedRoute.section
      : 'home'
  ) as 'home' | 'find-land' | 'offers' | 'orders' | 'profile';

  const navItems = [
    { id: 'home', label: t('navHome'), icon: Home },
    { id: 'find-land', label: t('navFindLand'), icon: Compass },
    { id: 'offers', label: t('navMyOffers', { defaultValue: 'My Offers' }), icon: FileCheck2 },
    { id: 'orders', label: t('navOrders', { defaultValue: 'Orders' }), icon: ShoppingBasket },
    {
      id: 'profile',
      label: t('navCompanyProfile', { defaultValue: 'Company Profile' }),
      icon: Building2,
    },
  ] as const;

  const fallback = (
    <Screen>
      <Card className="p-6 text-center text-sm text-[#526050]">{t('common.loading')}</Card>
    </Screen>
  );

  return (
    <div
      data-role-shell="company"
      className="min-h-screen bg-[#F4F7FB] text-[#1A2419] flex flex-col"
    >
      <RoleHeader roleTheme="company" />

      <div className="mx-auto w-full max-w-7xl px-3 sm:px-5 pt-4 flex-1 flex gap-5">
        <aside
          aria-label={t('shell.companyNavAria')}
          className="hidden lg:flex lg:flex-col w-60 shrink-0 space-y-2 pb-8"
        >
          <Card padding="sm" className="space-y-1.5 sticky top-20">
            <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-[#526050]">
              {t('shell.companyWorkspace')}
            </div>
            {!companyVerification.verified ? (
              <Chip tone="amber" className="w-full mb-1">
                {t('company.unverifiedShort', { defaultValue: 'Unverified · Not checked' })}
              </Chip>
            ) : (
              <Chip tone="green" className="w-full mb-1">
                {t('guardian.tierSystemCheckedShort')}
              </Chip>
            )}
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-voice-target={`nav-company-${item.id}`}
                  onClick={() => navigate(`/company/${item.id}`)}
                  className={`w-full min-h-[48px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-left transition cursor-pointer whitespace-nowrap ${
                    active ? 'bg-[#1E3A5F] text-white' : 'text-[#1A2419] hover:bg-[#F4F7FB]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </Card>
        </aside>

        <main className="flex-1 min-w-0">
          <Suspense fallback={fallback}>
            <Screen className="pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-12">
              <CompanyPortal />
            </Screen>
          </Suspense>
        </main>
      </div>

      {/* Company 5-Tab Mobile Bottom Bar (<1024px) */}
      <nav
        aria-label={t('shell.companyMobileNavAria')}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#1E3A5F]/20 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto max-w-2xl grid grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-voice-target={`nav-company-mobile-${item.id}`}
                onClick={() => navigate(`/company/${item.id}`)}
                className={`min-h-[56px] px-1 py-1.5 flex flex-col items-center justify-center text-[11px] font-semibold leading-tight text-center cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#1E3A5F] bg-[#1E3A5F]/10 border-t-2 border-[#1E3A5F]'
                    : 'text-[#526050]'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
