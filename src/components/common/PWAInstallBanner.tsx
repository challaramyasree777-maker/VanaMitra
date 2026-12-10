import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWA';

export const PWAInstallButton: React.FC = () => {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B5E20] px-3 py-2 text-xs font-semibold text-[#1B5E20] hover:bg-[#1B5E20]/5 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        {t('pwa.installApp')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD5] px-3 py-2 text-xs font-medium text-[#1A2419] hover:bg-white whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {t('pwa.installIos')}
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#E2DFD5]">
              <h3 className="text-lg font-bold text-[#1A2419]">{t('pwa.iosTitle')}</h3>
              <p className="mt-2 text-sm text-[#526050]">
                {t('pwa.iosStep1')}
                <br />
                {t('pwa.iosStep2')}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[48px] rounded-xl bg-[#1B5E20] py-2.5 text-sm font-semibold text-white"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-20 sm:right-auto z-30 flex items-center gap-2 rounded-xl bg-[#F9A825] px-3 py-2 text-xs font-semibold text-[#1A2419] border border-[#6D4C41]/20 shadow-md"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{t('pwa.offlineBar')}</span>
    </div>
  );
};

