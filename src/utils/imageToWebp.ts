export interface WebpImage {
  blob: Blob;
  width: number;
  height: number;
  /** Tiny color thumbnail used to recognize the same picture at another size. */
  fingerprint?: string;
  /** Dimensions and byte size of the same picture encoded at `counterpartMaxWidth`. */
  counterpart?: string;
}

export interface WebpOptions {
  maxWidth?: number;
  quality?: number;
  /** Also compute `fingerprint` and `counterpart`. */
  identify?: boolean;
  counterpartMaxWidth?: number;
}

const FINGERPRINT_GRID = 8;
const FINGERPRINT_CELL = 8;

/** Identifies one exact encoding of an image. */
export function encodingKey(width: number, height: number, size: number): string {
  return `${width}x${height}:${size}`;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo procesar la imagen en este navegador.');
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

async function encode(bitmap: ImageBitmap, maxWidth: number, quality: number) {
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const { canvas, ctx } = createCanvas(width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  // Browsers without a WebP encoder silently fall back to PNG.
  if (!blob || blob.type !== 'image/webp') {
    throw new Error('Tu navegador no puede convertir imágenes a WebP. Prueba con Chrome, Edge o Firefox actualizados.');
  }
  return { blob, width, height };
}

function fingerprintOf(bitmap: ImageBitmap): string {
  const side = FINGERPRINT_GRID * FINGERPRINT_CELL;
  const { ctx } = createCanvas(side, side);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(bitmap, 0, 0, side, side);
  const { data } = ctx.getImageData(0, 0, side, side);

  let hex = '';
  for (let row = 0; row < FINGERPRINT_GRID; row++) {
    for (let col = 0; col < FINGERPRINT_GRID; col++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        for (let y = 0; y < FINGERPRINT_CELL; y++) {
          for (let x = 0; x < FINGERPRINT_CELL; x++) {
            sum += data[((row * FINGERPRINT_CELL + y) * side + col * FINGERPRINT_CELL + x) * 4 + channel];
          }
        }
        hex += Math.round(sum / (FINGERPRINT_CELL * FINGERPRINT_CELL)).toString(16).padStart(2, '0');
      }
    }
  }
  return hex;
}

/** Mean per-channel difference (0-255) between two fingerprints. */
export function fingerprintDistance(a: string, b: string): number {
  if (a.length !== b.length || a.length !== FINGERPRINT_GRID * FINGERPRINT_GRID * 6) return Infinity;
  let total = 0;
  for (let i = 0; i < a.length; i += 2) {
    total += Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16));
  }
  return Number.isNaN(total) ? Infinity : total / (a.length / 2);
}

export async function imageToWebp(
  source: Blob,
  { maxWidth = 1920, quality = 0.82, identify = false, counterpartMaxWidth }: WebpOptions = {},
): Promise<WebpImage> {
  if (!source.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado no es una imagen.');
  }

  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const image: WebpImage = await encode(bitmap, maxWidth, quality);
    if (identify) {
      // Identifying data is optional and must never block an upload.
      try {
        image.fingerprint = fingerprintOf(bitmap);
        if (counterpartMaxWidth && bitmap.width > Math.min(maxWidth, counterpartMaxWidth)) {
          // A reused bitmap can encode differently, so decode again to reproduce a standalone upload.
          const fresh = await createImageBitmap(source, { imageOrientation: 'from-image' });
          try {
            const other = await encode(fresh, counterpartMaxWidth, quality);
            image.counterpart = encodingKey(other.width, other.height, other.blob.size);
          } finally {
            fresh.close();
          }
        }
      } catch (err) {
        console.warn('Could not fingerprint the image:', err);
      }
    }
    return image;
  } finally {
    bitmap.close();
  }
}
