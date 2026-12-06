import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
}

function isVideoMedia(src: string): boolean {
  const lower = src.trim().toLowerCase();
  if (lower.startsWith('data:video/mp4')) return true;
  const clean = lower.split('?')[0].split('#')[0];
  return clean.endsWith('.mp4');
}

export const SafeImage: React.FC<SafeImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FBE9F0] via-[#F9F4F8] to-[#E8F2FC] text-[#7A6A78] p-4 text-center ${className}`}
      >
        <ImageIcon className="w-6 h-6 mb-1.5 opacity-60" />
        <span className="text-xs font-medium line-clamp-2">{alt}</span>
      </div>
    );
  }

  if (isVideoMedia(src)) {
    return (
      <video
        src={src}
        autoPlay
        loop
        muted
        playsInline
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
