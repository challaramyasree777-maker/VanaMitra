import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  variant?: 'default' | 'highlight' | 'warning' | 'tint' | 'danger';
  className?: string;
  padding?: 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<NonNullable<CardProps['variant']>, string> = {
  default: 'border-[#E2DFD5] bg-white',
  highlight: 'border-[#1B5E20]/40 bg-[#1B5E20]/5',
  warning: 'border-[#F9A825]/60 bg-[#F9A825]/10',
  tint: 'border-[#E2DFD5] bg-[#FAF6EC]',
  danger: 'border-[#C62828]/50 bg-[#C62828]/5',
};

const PAD_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  sm: 'p-3 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  className = '',
  padding = 'md',
  ...rest
}) => {
  return (
    <section
      className={`min-w-0 rounded-2xl border ${VARIANT_CLASSES[variant]} ${PAD_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </section>
  );
};
