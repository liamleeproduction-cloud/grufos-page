import React, { useEffect, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "./GalleryComponent.scss";
import "../styles/lightbox.scss";
import { getCustomPhotos, PHOTOS_UPDATE_EVENT, type CustomPhoto } from "../utils/profileStorage";
import { toLightboxSlide } from "../utils/photoLightbox";
import { loadPublicGallery, type PublicGallery } from "../utils/publicGallery";
import { onProfileImagesStale } from "../utils/profileImages";

// How long to wait for Firebase before showing the build-time photos.
const FALLBACK_DELAY_MS = 6000;

interface Photo {
  id?: string;
  data: {
    image: string;
    title: string;
    photographer: string;
    category: string;
    year: number;
  };
}

interface GalleryProps {
  photos: Photo[];
  type: "personal" | "intro";
  photographerId?: string;
}

const toPhoto = (cp: CustomPhoto): Photo => ({
  id: cp.id,
  data: {
    image: cp.image,
    title: cp.title,
    photographer: cp.photographer,
    category: cp.category,
    year: cp.year,
  },
});

const GalleryComponent: React.FC<GalleryProps> = ({ photos: initialPhotos, type, photographerId }) => {
  const [open, setOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [orientation, setOrientation] = useState<string[]>([]);
  // A photographer's gallery stays empty until Firebase answers, so removed photos never flash.
  const [loadedPhotos, setLoadedPhotos] = useState<Photo[] | null>(photographerId ? null : initialPhotos);
  const displayPhotos = loadedPhotos ?? [];

  useEffect(() => {
    if (!photographerId) {
      setLoadedPhotos(initialPhotos);
      return;
    }

    let cancelled = false;
    let request = 0;
    let remote: PublicGallery | null = null;
    let settled = false;

    const render = () => {
      if (!settled) return;
      const local = [...getCustomPhotos(photographerId).map(toPhoto), ...initialPhotos];
      setLoadedPhotos(
        remote
          ? [...remote.photos.map(toPhoto), ...local.filter((photo) => !photo.id || !remote?.hiddenIds.has(photo.id))]
          : local,
      );
    };
    const settle = () => {
      settled = true;
      render();
    };

    const load = () => {
      const current = ++request;
      loadPublicGallery(photographerId)
        .then((gallery) => {
          if (!cancelled && current === request) remote = gallery;
        })
        .catch((err) => console.error("Error loading photos from Firebase:", err))
        .finally(() => {
          if (!cancelled && current === request) settle();
        });
    };

    const timer = window.setTimeout(() => {
      if (!settled) settle();
    }, FALLBACK_DELAY_MS);
    load();
    const unsubscribe = onProfileImagesStale(load);
    window.addEventListener(PHOTOS_UPDATE_EVENT, render);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe();
      window.removeEventListener(PHOTOS_UPDATE_EVENT, render);
    };
  }, [photographerId, initialPhotos]);

  // The profile header fills the photographer's name with one of the gallery images.
  useEffect(() => {
    const fill = document.querySelector(".photographer-header defs image");
    if (!fill || !loadedPhotos) return;
    const images = loadedPhotos.map((photo) => photo.data.image);
    const current = fill.getAttribute("href") ?? "";
    if (images.includes(current)) return;
    fill.setAttribute("href", images[Math.floor(Math.random() * images.length)] ?? "");
    const text = document.querySelector<SVGTextElement>(".photographer-header svg text");
    // Keep the name visible when the gallery is empty.
    if (text) text.style.fill = images.length > 0 ? "" : "#3f3f46";
  }, [loadedPhotos]);

  useEffect(() => {
    const ori = Array(loadedPhotos?.length ?? 0)
      .fill("left")
      .map(() => (Math.random() > 0.5 ? "left" : "right"));
    setOrientation(ori);
  }, [loadedPhotos]);

  const handleImageClick = (index: number) => {
    setCurrentIndex(index);
    setOpen(true);
  };

  return (
    <div className="gallery" aria-busy={!loadedPhotos}>
      {type === "personal" && loadedPhotos?.length === 0 && (
        <p className="gallery__empty">Aún no hay fotografías en esta galería.</p>
      )}
      {displayPhotos.map((photo, index) => (
        <div
          className={`gallery__item ${orientation[index]}`}
          key={photo.id ?? index}
          onClick={() => handleImageClick(index)}
        >
          <img
            src={photo.data.image}
            alt={photo.data.title}
            loading="lazy"
            className="gallery__image"
          />
          {type === "personal" && (
            <div className="gallery__info">
              <h3 className="gallery__title">
                {photo.data.title} {photo.data.year}
              </h3>
              <p className="gallery__category">{photo.data.category}</p>
            </div>
          )}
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

export default GalleryComponent;
