import React, { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, RoleHeader, Screen } from '../shared';

const AdminConsole = lazy(() =>
  import('../components/admin/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);

export const SystemShell: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div data-role-shell="system" className="min-h-screen bg-[#F3F4F6] text-[#1A2419] flex flex-col">
      <RoleHeader roleTheme="system" />
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-5 pt-4 flex-1">
        <main className="min-w-0">
          <Suspense
            fallback={
              <Screen>
                <Card className="p-6 text-center text-sm text-[#526050]">
                  {t('common.loading')}
                </Card>
              </Screen>
            }
          >
            <Screen>
              <AdminConsole />
            </Screen>
          </Suspense>
        </main>
      </div>
    </div>
  );
};
