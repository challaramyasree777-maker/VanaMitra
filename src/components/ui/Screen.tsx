import React from 'react';

interface ScreenProps {
  children: React.ReactNode;
  className?: string;
}

export const Screen: React.FC<ScreenProps> = ({ children, className = '' }) => {
  return (
    <div
      className={`mx-auto w-full max-w-7xl min-w-0 space-y-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] ${className}`}
    >
      {children}
    </div>
  );
};
