import React, { useEffect, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "./GalleryComponent.scss";
import "../styles/lightbox.scss";
import { getCustomPhotos, PHOTOS_UPDATE_EVENT } from "../utils/profileStorage";
import { toLightboxSlide } from "../utils/photoLightbox";
import { useDeletedPhotoIds } from "../utils/deletedPhotos";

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

const GalleryComponent: React.FC<GalleryProps> = ({ photos: initialPhotos, type, photographerId }) => {
  const [open, setOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [orientation, setOrientation] = useState<string[]>([]);
  const [displayPhotos, setDisplayPhotos] = useState<Photo[]>(initialPhotos);
  const deletedIds = useDeletedPhotoIds(photographerId);

  useEffect(() => {
    const keptPhotos = initialPhotos.filter((photo) => !photo.id || !deletedIds.has(photo.id));
    const loadPhotos = () => {
      if (photographerId) {
        const custom = getCustomPhotos(photographerId);
        if (custom && custom.length > 0) {
          const customConverted: Photo[] = custom.map((cp) => ({
            data: {
              image: cp.image,
              title: cp.title,
              photographer: cp.photographer,
              category: cp.category,
              year: cp.year,
            },
          }));
          setDisplayPhotos([...customConverted, ...keptPhotos]);
          return;
        }
      }
      setDisplayPhotos(keptPhotos);
    };

    loadPhotos();

    const handleUpdate = () => {
      loadPhotos();
    };

    window.addEventListener(PHOTOS_UPDATE_EVENT, handleUpdate);
    return () => {
      window.removeEventListener(PHOTOS_UPDATE_EVENT, handleUpdate);
    };
  }, [photographerId, initialPhotos, deletedIds]);

  // The profile header fills the photographer's name with a gallery image; replace it if that photo was deleted.
  useEffect(() => {
    const fill = document.querySelector(".photographer-header defs image");
    const href = fill?.getAttribute("href");
    const isDeleted = (photo: Photo) => Boolean(photo.id && deletedIds.has(photo.id));
    if (fill && href && initialPhotos.some((photo) => isDeleted(photo) && photo.data.image === href)) {
      const replacement = initialPhotos.find((photo) => !isDeleted(photo))?.data.image;
      fill.setAttribute("href", replacement ?? "");
      const text = document.querySelector<SVGTextElement>(".photographer-header svg text");
      // Keep the name visible once the gallery is empty.
      if (!replacement && text) text.style.fill = "#3f3f46";
    }
  }, [deletedIds, initialPhotos]);

  useEffect(() => {
    const ori = Array(displayPhotos.length)
      .fill("left")
      .map(() => (Math.random() > 0.5 ? "left" : "right"));
    setOrientation(ori);
  }, [displayPhotos]);

  const handleImageClick = (index: number) => {
    setCurrentIndex(index);
    setOpen(true);
  };

  return (
    <div className="gallery">
      {displayPhotos.map((photo, index) => (
        <div
          className={`gallery__item ${orientation[index]}`}
          key={index}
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
