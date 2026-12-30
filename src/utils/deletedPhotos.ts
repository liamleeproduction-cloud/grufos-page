import { useEffect, useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

/** Ids of build-time photos their owners deleted. Stays empty if Firebase can't be reached. */
export function useDeletedPhotoIds(photographerId?: string): ReadonlySet<string> {
  const [deleted, setDeleted] = useState(NONE);

  useEffect(() => {
    let cancelled = false;

    const load = () => {
      import('./photoService')
        .then((service) => service.getDeletedPhotoIds(photographerId))
        .then((ids) => {
          if (!cancelled) setDeleted(ids);
        })
        .catch((err) => console.error('Error loading deleted photos from Firebase:', err));
    };
    // Pages restored by the back button may predate a deletion.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) load();
    };

    load();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      cancelled = true;
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [photographerId]);

  return deleted;
}
