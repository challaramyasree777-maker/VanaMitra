import React from 'react';

interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export const Field: React.FC<FieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = '',
}) => {
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-semibold text-[#1A2419] leading-snug"
      >
        {label}
      </label>
      <div className="min-w-0">{children}</div>
      {hint && !error && <p className="text-xs text-[#526050] leading-relaxed">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-[#C62828] leading-relaxed">
          {error}
        </p>
      )}
    </div>
  );
};

export const INPUT_CLASS =
  'w-full min-w-0 min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3.5 py-2.5 text-base text-[#1A2419] focus:border-[#1B5E20] focus:outline-none';
