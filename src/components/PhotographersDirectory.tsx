import React, { useEffect, useState } from 'react';
import PhotographerCard from './PhotographerCard';
import { getActivePhotographers, type PublicPhotographer } from '../utils/photographerService';

const PhotographersDirectory: React.FC = () => {
  const [photographers, setPhotographers] = useState<PublicPhotographer[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getActivePhotographers()
      .then((list) => {
        if (!cancelled) setPhotographers(list);
      })
      .catch((err) => {
        console.error('Error loading photographers from Firebase:', err);
        if (!cancelled) {
          setError(true);
          setPhotographers([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!photographers) {
    return <p className="photographers-status">Cargando fotógrafos…</p>;
  }

  if (error) {
    return <p className="photographers-status">No se pudieron cargar los fotógrafos.</p>;
  }

  if (photographers.length === 0) {
    return <p className="photographers-status">Aún no hay fotógrafos activos.</p>;
  }

  return (
    <>
      {photographers.map((photographer) => (
        <PhotographerCard
          key={photographer.uniqueId}
          photographer={{
            name: photographer.name,
            uniqueId: photographer.uniqueId,
            image: photographer.image,
            location: photographer.location,
          }}
        />
      ))}
    </>
  );
};

export default PhotographersDirectory;
