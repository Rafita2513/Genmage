// Descarga de una imagen a partir de su enlace directo, sin servidor.
// Solo se puede leer el archivo si el sitio permite peticiones desde otras webs (CORS);
// si no, la pantalla muestra la imagen para guardarla manteniéndola pulsada.
import { downloadMedia } from './xmedia.js';

/**
 * Primer enlace web del texto. Los http:// pasan a https:// porque la app
 * se sirve por HTTPS y el navegador bloquea lo demás.
 * @returns {string|null}
 */
export function parseImageUrl(text) {
  const match = String(text ?? '').match(/https?:\/\/[^\s]+/i);
  if (!match) return null;
  try {
    const url = new URL(match[0]);
    url.protocol = 'https:';
    return url.href;
  } catch {
    return null;
  }
}

const ascii = (bytes, from, to) => String.fromCharCode(...bytes.slice(from, to));

/**
 * Reconoce el formato por los primeros bytes (el content-type del servidor no siempre es fiable).
 * @returns {{mime: string, ext: string} | null}
 */
export function sniffImage(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG') return { mime: 'image/png', ext: 'png' };
  if (ascii(bytes, 0, 4) === 'GIF8') return { mime: 'image/gif', ext: 'gif' };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (ascii(bytes, 4, 8) === 'ftyp') {
    const brand = ascii(bytes, 8, 12);
    if (brand.startsWith('avi')) return { mime: 'image/avif', ext: 'avif' };
    if (['heic', 'heix', 'mif1'].includes(brand)) return { mime: 'image/heic', ext: 'heic' };
  }
  return null;
}

/** Nombre de archivo a partir del enlace: `foto.jpg`, o `imagen.jpg` si no trae nombre. */
export function imageFileName(url, ext) {
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';
  const name = last
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${name || 'imagen'}.${ext}`;
}

/**
 * Descarga la imagen como archivo listo para compartir.
 * @returns {Promise<File>}
 * @throws {Error} con `code`: 'not-image' | 'blocked'. La cancelación se deja pasar.
 */
export async function fetchImage(url, { fetchImpl, onProgress, signal } = {}) {
  let blob;
  try {
    blob = await downloadMedia(url, { fetchImpl, onProgress, signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    // CORS, sin conexión o respuesta de error: desde el navegador no se distinguen bien.
    throw Object.assign(new Error('No se pudo leer la imagen'), { code: 'blocked' });
  }
  const kind = sniffImage(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
  if (!kind) throw Object.assign(new Error('No es una imagen'), { code: 'not-image' });
  return new File([blob], imageFileName(url, kind.ext), { type: kind.mime });
}
