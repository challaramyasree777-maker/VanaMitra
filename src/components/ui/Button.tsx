import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';
  size?: 'md' | 'compact';
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-[#1B5E20] text-white border-[#1B5E20] hover:bg-[#154A19]',
  secondary: 'bg-white text-[#1A2419] border-[#E2DFD5] hover:border-[#1B5E20]',
  ghost: 'bg-[#FAF6EC] text-[#1A2419] border-[#E2DFD5] hover:bg-[#EFEAD9]',
  danger: 'bg-[#C62828] text-white border-[#C62828] hover:bg-[#A61E1E]',
  amber: 'bg-[#F9A825]/20 text-[#1A2419] border-[#F9A825] hover:bg-[#F9A825]/30',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const heightClass = size === 'compact' ? 'min-h-[44px] px-3.5 py-2 text-sm' : 'min-h-[56px] px-4 py-3 text-base';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border font-semibold whitespace-normal text-center leading-snug transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${heightClass} ${VARIANT_CLASSES[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
