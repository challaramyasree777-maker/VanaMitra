import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataFreshnessStatus } from '../domain/types';

export interface DataBadgeProps {
  status: DataFreshnessStatus;
  source?: string;
  asOf?: string;
  compact?: boolean;
  className?: string;
}

const BADGE_STYLES: Record<
  DataFreshnessStatus,
  {
    bg: string;
    border: string;
    text: string;
    labelKey: string;
    defaultLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  LIVE: {
    bg: 'bg-[#E8F5E9]',
    border: 'border-[#2E7D32]/40',
    text: 'text-[#1B5E20]',
    labelKey: 'dataStatus.live',
    defaultLabel: 'LIVE',
    Icon: CheckCircle2,
  },
  CACHED: {
    bg: 'bg-[#E3F2FD]',
    border: 'border-[#1565C0]/40',
    text: 'text-[#0D47A1]',
    labelKey: 'dataStatus.cached',
    defaultLabel: 'CACHED',
    Icon: Clock,
  },
  SAMPLE: {
    bg: 'bg-[#FFF8E1]',
    border: 'border-[#D97706]/60',
    text: 'text-[#92400E]',
    labelKey: 'dataStatus.sampleWarning',
    defaultLabel: 'Sample data — not live',
    Icon: AlertTriangle,
  },
  AI_ESTIMATE: {
    bg: 'bg-[#F3E8FF]',
    border: 'border-[#7E22CE]/40',
    text: 'text-[#581C87]',
    labelKey: 'dataStatus.aiEstimate',
    defaultLabel: 'AI ESTIMATE',
    Icon: Sparkles,
  },
  UNAVAILABLE: {
    bg: 'bg-[#FEE2E2]',
    border: 'border-[#B91C1C]/40',
    text: 'text-[#991B1B]',
    labelKey: 'dataStatus.unavailable',
    defaultLabel: 'Unavailable',
    Icon: WifiOff,
  },
};

export const DataBadge: React.FC<DataBadgeProps> = ({
  status,
  source,
  asOf,
  compact = false,
  className = '',
}) => {
  const { t } = useTranslation();
  const cfg = BADGE_STYLES[status] || BADGE_STYLES.SAMPLE;
  const Icon = cfg.Icon;
  const formattedDate = asOf
    ? (() => {
        const d = new Date(asOf);
        return Number.isNaN(d.getTime()) ? asOf : d.toLocaleDateString('en-IN');
      })()
    : null;

  return (
    <div
      data-data-status={status}
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold leading-tight ${cfg.bg} ${cfg.border} ${cfg.text} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{t(cfg.labelKey, { defaultValue: cfg.defaultLabel })}</span>
      {!compact && source && <span className="opacity-85">· {source}</span>}
      {!compact && formattedDate && (
        <span className="opacity-85 tabular-nums">
          · {t('dataStatus.asOf', { date: formattedDate, defaultValue: `as of ${formattedDate}` })}
        </span>
      )}
    </div>
  );
};

/**
 * Resolves a G1 status cleanly from legacy `isDemo` / `freshnessStatus` fields.
 */
export function resolveFreshnessStatus(input: {
  freshnessStatus?: DataFreshnessStatus;
  isDemo?: boolean;
  source?: string;
  unavailable?: boolean;
}): DataFreshnessStatus {
  if (input.unavailable) return 'UNAVAILABLE';
  if (input.freshnessStatus) return input.freshnessStatus;
  if (input.isDemo) return 'SAMPLE';
  if (input.source && /cache|snapshot|offline/i.test(input.source)) return 'CACHED';
  return 'LIVE';
}

/**
 * Ensures voice synthesis clearly discloses whenever numeric values come from SAMPLE fallback.
 */
export function formatSpokenProvenance(
  status: DataFreshnessStatus,
  spokenText: string,
  t: (k: string, opts?: Record<string, unknown>) => string
): string {
  if (status === 'SAMPLE') {
    const prefix = t('dataStatus.spokenSamplePrefix', {
      defaultValue: 'This is sample data, not today’s live value.',
    });
    return `${prefix} ${spokenText}`;
  }
  if (status === 'CACHED') {
    const prefix = t('dataStatus.spokenCachedPrefix', {
      defaultValue: 'Showing last cached reading.',
    });
    return `${prefix} ${spokenText}`;
  }
  return spokenText;
}
