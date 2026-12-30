import React from 'react';
import PhotographerAvatar from './PhotographerAvatar';
import './PhotographerCard.scss';

interface Photographer {
  name: string;
  uniqueId: string;
  image: string;
  location: string;
}

interface Props {
  photographer: Photographer;
}

const PhotographerCard: React.FC<Props> = ({ photographer }) => {
  const { uniqueId, name, image, location } = photographer;
  return (
    <a href={`/fotografos/${uniqueId}`} className="photographer-card">
      <div className="photographer-card__image">
        <PhotographerAvatar photographerId={uniqueId} name={name} fallback={image} />
      </div>
      <h2 className="photographer-card__name">{name}</h2>
      {location ? <p>{location}</p> : null}
    </a>
  );
};

export default PhotographerCard;
