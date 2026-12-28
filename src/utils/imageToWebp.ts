export interface WebpImage {
  blob: Blob;
  width: number;
  height: number;
}

export interface WebpOptions {
  maxWidth?: number;
  quality?: number;
}

export async function imageToWebp(
  source: Blob,
  { maxWidth = 1920, quality = 0.82 }: WebpOptions = {},
): Promise<WebpImage> {
  if (!source.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado no es una imagen.');
  }

  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, maxWidth / bitmap.width);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo procesar la imagen en este navegador.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    // Browsers without a WebP encoder silently fall back to PNG.
    if (!blob || blob.type !== 'image/webp') {
      throw new Error('Tu navegador no puede convertir imágenes a WebP. Prueba con Chrome, Edge o Firefox actualizados.');
    }
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}

// Fetches a remote image so it can be converted; the host must allow CORS.
export async function fetchImageBlob(url: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors' });
  } catch {
    throw new Error('No se pudo descargar la imagen desde esa URL (el servidor no permite CORS). Descárgala y súbela como archivo.');
  }
  if (!res.ok) throw new Error(`No se pudo descargar la imagen (HTTP ${res.status}).`);
  return res.blob();
}
