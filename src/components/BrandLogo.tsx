import { useState } from 'react';
import { Shield } from 'lucide-react';
import { ASSETS } from '../lib/constants';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  dark?: boolean;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-lg',
  lg: 'w-14 h-14 rounded-xl',
  xl: 'w-20 h-20 rounded-2xl',
};

export function BrandLogo({ size = 'md', showText = false, subtitle, dark = true }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="flex items-center gap-3 shrink-0">
      <div
        className={`${SIZE_MAP[size]} overflow-hidden bg-[#0A0D12] border border-slate-700/60 flex items-center justify-center shrink-0`}
      >
        {!imgError ? (
          <img
            src={ASSETS.logo}
            alt="Logo AJ WARRIOS Futsal Academy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <Shield className="w-1/2 h-1/2 text-[#0066FF]" />
        )}
      </div>
      {showText && (
        <div className="min-w-0">
          <div
            className={`font-display font-bold tracking-tight leading-none whitespace-nowrap ${
              dark ? 'text-white' : 'text-slate-900'
            } ${size === 'xl' ? 'text-2xl' : size === 'lg' ? 'text-lg' : 'text-base'}`}
          >
            AJ WARRIOS
          </div>
          {subtitle && (
            <div
              className={`text-xs mt-1 truncate ${
                dark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
