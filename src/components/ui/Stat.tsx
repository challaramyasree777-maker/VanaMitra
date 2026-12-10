import React from 'react';

interface StatProps {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: 'default' | 'green' | 'amber' | 'red';
}

const VALUE_COLOR: Record<NonNullable<StatProps['tone']>, string> = {
  default: 'text-[#1A2419]',
  green: 'text-[#1B5E20]',
  amber: 'text-[#6D4C41]',
  red: 'text-[#C62828]',
};

export const Stat: React.FC<StatProps> = ({
  label,
  value,
  sublabel,
  tone = 'default',
}) => {
  return (
    <div className="min-w-0 rounded-xl border border-[#E2DFD5] bg-[#FAF6EC] p-3 space-y-1">
      <div className="text-xs font-medium text-[#526050] leading-snug">{label}</div>
      <div className={`text-lg font-bold tabular-nums leading-snug ${VALUE_COLOR[tone]}`}>
        {value}
      </div>
      {sublabel && <div className="text-xs text-[#526050] leading-relaxed">{sublabel}</div>}
    </div>
  );
};
