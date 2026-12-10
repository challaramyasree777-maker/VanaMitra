import React from 'react';
import { AlertTriangle } from 'lucide-react';
import i18n from '../../i18n';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error) {
    const msg = String(error?.message || '');
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('ChunkLoadError');
    if (isChunkError && typeof window !== 'undefined') {
      const key = 'vm_chunk_reload_once';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6EC] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#C62828]/30 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#C62828] font-bold text-lg">
              <AlertTriangle className="w-6 h-6" />
              <span>{i18n.t('errorBoundary.title')}</span>
            </div>
            <p className="text-sm text-[#526050]">{i18n.t('errorBoundary.desc')}</p>
            <p className="text-xs font-mono-num bg-[#FAF6EC] p-3 rounded-lg text-[#1A2419] break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full rounded-xl bg-[#1B5E20] py-3 text-sm font-semibold text-white"
            >
              {i18n.t('errorBoundary.reloadBtn')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

