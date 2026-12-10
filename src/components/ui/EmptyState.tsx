import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}) => {
  return (
    <div className="min-w-0 rounded-2xl border border-[#E2DFD5] bg-white p-5 sm:p-6 text-center space-y-3">
      {icon && (
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1B5E20]/10 text-[#1B5E20]">
          {icon}
        </div>
      )}
      <h2 className="text-xl font-bold text-[#1A2419] leading-snug">{title}</h2>
      <p className="mx-auto max-w-xl text-sm text-[#526050] leading-relaxed">{description}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {actionLabel && onAction && (
            <Button variant="primary" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <Button variant="secondary" onClick={onSecondaryAction}>
              {secondaryLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
