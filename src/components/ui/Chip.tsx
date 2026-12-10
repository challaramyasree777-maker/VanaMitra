import React from 'react';

interface ChipProps {
  children: React.ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'soil';
  interactive?: boolean;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  'data-voice-target'?: string;
}

const TONES: Record<NonNullable<ChipProps['tone']>, string> = {
  neutral: 'border-[#E2DFD5] bg-[#FAF6EC] text-[#1A2419]',
  green: 'border-[#1B5E20]/30 bg-[#1B5E20]/10 text-[#1B5E20]',
  amber: 'border-[#F9A825]/60 bg-[#F9A825]/20 text-[#5D4037]',
  red: 'border-[#C62828]/40 bg-[#C62828]/10 text-[#C62828]',
  blue: 'border-[#1E88E5]/40 bg-[#1E88E5]/10 text-[#1565C0]',
  soil: 'border-[#6D4C41]/40 bg-[#6D4C41]/10 text-[#6D4C41]',
};

export const Chip: React.FC<ChipProps> = ({
  children,
  tone = 'neutral',
  interactive = false,
  active = false,
  onClick,
  className = '',
  'data-voice-target': dataVoiceTarget,
}) => {
  const base = `inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-normal text-left leading-snug max-w-full ${
    active ? 'border-[#1B5E20] bg-[#1B5E20] text-white' : TONES[tone]
  } ${className}`;

  if (interactive || onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-voice-target={dataVoiceTarget}
        className={`${base} min-h-[44px] cursor-pointer transition`}
      >
        {children}
      </button>
    );
  }

  return (
    <span data-voice-target={dataVoiceTarget} className={base}>
      {children}
    </span>
  );
};
