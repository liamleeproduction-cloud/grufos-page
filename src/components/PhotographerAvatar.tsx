import React, { useEffect, useState } from 'react';
import { loadProfileImage, onProfileImagesStale } from '../utils/profileImages';

// How long to keep the frame empty before showing the fallback image.
const FALLBACK_DELAY_MS = 4000;

interface Props {
  photographerId: string;
  name: string;
  fallback: string;
}

/** Shows the photographer's profile image from Firebase, or `fallback` when there is none. */
const PhotographerAvatar: React.FC<Props> = ({ photographerId, name, fallback }) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let request = 0;

    const load = () => {
      const current = ++request;
      loadProfileImage(photographerId).then((image) => {
        if (cancelled || current !== request) return;
        setSrc((prev) => image ?? prev ?? fallback);
      });
    };

    const timer = window.setTimeout(() => setSrc((prev) => prev ?? fallback), FALLBACK_DELAY_MS);
    load();
    const unsubscribe = onProfileImagesStale(load);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [photographerId, fallback]);

  if (!src) return null;

  return (
    <img
      src={src}
      alt={name}
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
};

export default PhotographerAvatar;
