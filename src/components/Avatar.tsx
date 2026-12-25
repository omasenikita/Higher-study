import { useState } from 'react';

interface StudentAvatarProps {
  src: string;
  alt: string;
  initials: string;
  sizeClass?: string;
}

export function StudentAvatar({
  src,
  alt,
  initials,
  sizeClass = 'w-11 h-11',
}: StudentAvatarProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-full bg-hs-tint text-hs-primary font-semibold text-sm flex items-center justify-center border border-hs-tint-border`}
        aria-label={alt}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-full object-cover object-top border border-[#E2E6ED] bg-[#F1F3F6]`}
    />
  );
}
