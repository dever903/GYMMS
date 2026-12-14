'use client';

import React, { useEffect, useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string | null;
  sizeClass?: string;
  textClass?: string;
}

export function Avatar({
  name,
  src,
  sizeClass = 'h-8 w-8',
  textClass = 'text-xs',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const initials = (name || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (src && !imgError) {
    return (
      <img
        key={src || name}
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-[#CDB4DB]/[0.08]`}
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-[#151F35] border border-[#CDB4DB]/[0.08] font-medium text-[#CDB4DB] ${textClass}`}
    >
      {initials || 'M'}
    </div>
  );
}
