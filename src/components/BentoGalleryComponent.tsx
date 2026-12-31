import React from "react";
import Lightbox from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "./BentoGallery.scss";
import "../styles/lightbox.scss";
import { toLightboxSlide } from "../utils/photoLightbox";
import type { CustomPhoto } from "../utils/profileStorage";

const VISIBLE_PHOTOS = 10;

interface Photo {
  id: string;
  data: {
    image: string;
    title: string;
    photographer: string;
    category: string;
    year: number;
    photographerId: string;
  };
}

const toPhoto = (photo: CustomPhoto): Photo => ({
  id: photo.id,
  data: {
    image: photo.image,
    title: photo.title,
    photographer: photo.photographer,
    category: photo.category,
    year: photo.year,
    photographerId: photo.photographerId,
  },
});

const BentoGalleryComponent: React.FC = () => {
  const [photos, setPhotos] = React.useState<Photo[] | null>(null);
  const [open, setOpen] = React.useState(false);
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [shuffledClassNames, setShuffledClassNames] = React.useState<string[]>(
    [],
  );
  const [templateBentoSelected, setTemplateBento] = React.useState<string>("default");

  React.useEffect(() => {
    let cancelled = false;

    import("../utils/publicGallery")
      .then((gallery) => gallery.loadHomeGalleryPhotos())
      .then((remote) => {
        if (cancelled) return;
        const shuffled = [...remote].sort(() => Math.random() - 0.5).slice(0, VISIBLE_PHOTOS);
        setPhotos(shuffled.map(toPhoto));
      })
      .catch((err) => {
        console.error("Error loading photos from Firebase:", err);
        if (!cancelled) setPhotos([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    const classNames = [
      "bento-gallery__item--1",
      "bento-gallery__item--2",
      "bento-gallery__item--3",
      "bento-gallery__item--4",
      "bento-gallery__item--5",
      "bento-gallery__item--6",
      "bento-gallery__item--7",
      "bento-gallery__item--8",
      "bento-gallery__item--9",
      "bento-gallery__item--10",
    ];

    // Shuffle the class names randomly
    const shuffled = [...classNames].sort(() => Math.random() - 0.5);

    setShuffledClassNames(shuffled);

    const templateBento = ["default", "hello", "hey", "happy"];

    const selected = templateBento[Math.floor(Math.random() * (3 - 0) + 0)]

    setTemplateBento(selected)

  }, [photos]);

  const handleImageClick = (index: number) => {
    setCurrentIndex(index);
    setOpen(true);
  };

  const displayPhotos = photos ?? [];

  return (
    <div className={`bento-gallery ${templateBentoSelected}`} aria-busy={!photos}>
      {photos?.length === 0 && (
        <p className="bento-gallery__empty">Aún no hay fotografías en la galería.</p>
      )}
      {displayPhotos.map((photo, index) => (
        <div
          className={`bento-gallery__item ${shuffledClassNames[index]}`}
          key={photo.id}
          onClick={() => handleImageClick(index)}
        >
          <img
            src={photo.data.image}
            alt={photo.data.title}
            loading="lazy"
            className="bento-gallery__image"
          />
          <div className="bento-gallery__info">
            <h3 className="bento-gallery__title">
              {photo.data.title} {photo.data.year}
            </h3>
            <p className="bento-gallery__photographer">
              By <a href={`/fotografos/${photo.data.photographerId}`}>{photo.data.photographer}</a>
            </p>
            <p className="bento-gallery__category">{photo.data.category}</p>
          </div>
          
        </div>
      ))}
      <Lightbox
        open={open}
        close={() => setOpen(false)}
        plugins={[Captions, Counter]}
        counter={{ container: { style: { left: "unset", right: 56 } } }}
        slides={displayPhotos.map(toLightboxSlide)}
        index={currentIndex}
      />
    </div>
  );
};

export default BentoGalleryComponent;
