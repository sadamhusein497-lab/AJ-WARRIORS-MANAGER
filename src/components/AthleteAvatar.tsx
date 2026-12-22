import { useState } from 'react';
import { User } from 'lucide-react';

interface AthleteAvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function AthleteAvatar({ src, name, size = 'sm', className = '' }: AthleteAvatarProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Foto ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-lg object-cover bg-slate-200 shrink-0 border border-slate-200 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Avatar ${name}`}
      className={`${SIZE_CLASSES[size]} rounded-lg bg-slate-900 text-white font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initials || <User className="w-1/2 h-1/2 text-slate-400" />}
    </div>
  );
}
