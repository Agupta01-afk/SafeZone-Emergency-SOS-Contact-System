import React, { useState } from 'react';
import { getInitials } from '../utils/safezoneLogic';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string;
  useInitials?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-16 h-16 text-lg',
};

export function UserAvatar({
  name,
  avatarUrl,
  useInitials = false,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(avatarUrl) && !useInitials && !imgFailed;

  if (showImage) {
    return (
      <img
        src={avatarUrl}
        alt={`${name} profile`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} initials avatar`}
      className={`${SIZE_CLASSES[size]} rounded-full bg-navy-800 text-white font-display font-semibold flex items-center justify-center border border-navy-700 shrink-0 ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
