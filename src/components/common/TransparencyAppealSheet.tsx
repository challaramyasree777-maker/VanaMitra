import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { GuardianDecisionLog } from '../../domain/types';
import { apiClient } from '../../services/apiClient';
import { useApp } from '../../context/AppContext';
import { Card, Chip, Sheet } from '../ui';

interface TransparencyAppealSheetProps {
  open: boolean;
  onClose: () => void;
  targetType:
    | 'company'
    | 'parcel'
    | 'produce_listing'
    | 'land_interest'
    | 'message'
    | 'crop_knowledge'
    | 'expert_ticket'
    | 'deal'
    | 'user';
  targetId: string;
  targetLabel?: string;
}

export const TransparencyAppealSheet: React.FC<TransparencyAppealSheetProps> = ({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
}) => {
  const { t } = useTranslation();
  const { guardianDecisions } = useApp();
  const [serverDecisions, setServerDecisions] = useState<GuardianDecisionLog[]>([]);

  useEffect(() => {
    if (!open || !targetId) return;
    apiClient
      .fetchWhyDecision(targetType, targetId)
      .then((res) => {
        if (Array.isArray(res?.decisions)) setServerDecisions(res.decisions);
      })
      .catch(() => {
        // Retain local context entries when offline
      });
  }, [open, targetId, targetType]);

  const combinedDecisions = React.useMemo(() => {
    const map = new Map<string, GuardianDecisionLog>();
    for (const d of guardianDecisions) {
      if (d.targetType === targetType && d.targetId === targetId) map.set(d.id, d);
    }
    for (const d of serverDecisions) {
      map.set(d.id, d);
    }
    return Array.from(map.values()).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [guardianDecisions, serverDecisions, targetId, targetType]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('guardian.whyDecidedTitle', { defaultValue: 'Why was this decided?' })}
      subtitle={targetLabel || `${targetType} · ${targetId}`}
    >
      <div className="space-y-4">
        <Card variant="tint" padding="sm" className="text-xs text-[#526050] flex items-start gap-2">
          <Info className="w-4 h-4 text-[#1B5E20] shrink-0 mt-0.5" />
          <span>
            {t('guardian.decisionsExplainer', {
              defaultValue:
                'VanaMitra Guardian records every automated rule, AI check, and timestamped threshold decision in an append-only audit log.',
            })}
          </span>
        </Card>

        {combinedDecisions.length === 0 ? (
          <Card variant="tint" padding="sm" className="text-xs text-[#526050]">
            {t('guardian.noDecisionsYet', {
              defaultValue: 'No automated governance actions recorded for this item yet.',
            })}
          </Card>
        ) : (
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {combinedDecisions.map((d) => (
              <Card key={d.id} padding="sm" className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Chip
                    tone={
                      d.decision === 'system_checked' ||
                      d.decision === 'auto_checked' ||
                      d.decision === 'allowed' ||
                      d.decision === 'restored'
                        ? 'green'
                        : d.decision === 'auto_hidden' ||
                            d.decision === 'suspended' ||
                            d.decision === 'dispute_frozen' ||
                            d.decision === 'downgraded'
                          ? 'red'
                          : 'amber'
                    }
                  >
                    {d.decision.replace(/_/g, ' ')}
                  </Chip>
                  <span className="font-mono-num text-[11px] text-[#526050]">
                    {new Date(d.timestamp).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="font-semibold text-[#1A2419]">{d.reason}</div>
                <div className="text-[11px] text-[#526050] flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>
                    Rule: <code className="font-mono-num">{d.ruleId}</code>
                  </span>
                  <span>
                    Model: <code className="font-mono-num">{d.modelId}</code>
                  </span>
                </div>
                {d.inputSummary && (
                  <div className="text-[11px] text-[#526050] bg-[#FAF6EC] rounded-lg px-2 py-1">
                    {d.inputSummary}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
};
