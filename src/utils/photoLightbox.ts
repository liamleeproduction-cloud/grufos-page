export interface LightboxPhoto {
  data: {
    image: string;
    title: string;
    photographer: string;
    category: string;
    year: number;
  };
}

export function toLightboxSlide(photo: LightboxPhoto) {
  return {
    src: photo.data.image,
    title: photo.data.title,
    description: `By ${photo.data.photographer} · ${photo.data.year} · ${photo.data.category}`,
  };
}
