// Descarga de vídeos y fotos de posts de X (Twitter) desde el propio navegador.
// Usa las APIs públicas de FxTwitter y vxTwitter, que permiten peticiones desde
// otras webs (CORS); los vídeos de video.twimg.com también, así que no hace falta servidor.

const X_HOSTS = ['x.com', 'twitter.com', 'fxtwitter.com', 'fixupx.com', 'vxtwitter.com', 'fixvx.com'];

/**
 * Extrae usuario e id de un enlace de post de X. Admite texto alrededor
 * (lo que copia la hoja Compartir) y dominios como mobile.twitter.com o fxtwitter.com.
 * @returns {{user: string, id: string} | null}
 */
export function parseTweetUrl(text) {
  const match = String(text ?? '').match(/https?:\/\/[^\s]+/i);
  if (!match) return null;
  let url;
  try {
    url = new URL(match[0]);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|mobile)\./, '');
  if (!X_HOSTS.includes(host)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const i = parts.indexOf('status');
  if (i < 0 || !/^\d+$/.test(parts[i + 1] ?? '')) return null;
  const user = i > 0 && parts[i - 1] !== 'web' ? parts[i - 1] : 'i';
  return { user, id: parts[i + 1] };
}

export const isInstagramUrl = (text) => /https?:\/\/(www\.)?instagram\.com\//i.test(String(text ?? ''));

/** Respuesta de FxTwitter → lista común de medios. */
export function fromFx(json) {
  const all = json?.tweet?.media?.all ?? [];
  return all
    .map((m) => ({
      type: m.type === 'photo' ? 'photo' : m.type === 'gif' ? 'gif' : 'video',
      url: m.url,
      thumb: m.type === 'photo' ? m.url : m.thumbnail_url ?? null,
      width: m.width ?? null,
      height: m.height ?? null,
    }))
    .filter((m) => m.url);
}

/** Respuesta de vxTwitter → lista común de medios. */
export function fromVx(json) {
  const all = json?.media_extended ?? [];
  return all
    .map((m) => ({
      type: m.type === 'image' ? 'photo' : m.type === 'gif' ? 'gif' : 'video',
      url: m.url,
      thumb: m.type === 'image' ? m.url : m.thumbnail_url ?? null,
      width: m.size?.width ?? null,
      height: m.size?.height ?? null,
    }))
    .filter((m) => m.url);
}

const SOURCES = [
  { api: ({ user, id }) => `https://api.fxtwitter.com/${user}/status/${id}`, read: fromFx },
  { api: ({ user, id }) => `https://api.vxtwitter.com/${user}/status/${id}`, read: fromVx },
];

/**
 * Busca los medios de un post. Prueba FxTwitter y, si falla, vxTwitter.
 * @returns {Promise<Array<{type: 'video'|'gif'|'photo', url: string, thumb: string|null, width: number|null, height: number|null}>>}
 * @throws {Error} con `code`: 'bad-url' | 'no-media' | 'network'
 */
export async function fetchTweetMedia(text, { fetchImpl = globalThis.fetch, signal } = {}) {
  const ref = parseTweetUrl(text);
  if (!ref) throw Object.assign(new Error('Enlace no válido'), { code: 'bad-url' });
  let reached = false;
  for (const source of SOURCES) {
    try {
      const res = await fetchImpl(source.api(ref), { signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) continue;
      reached = true;
      const media = source.read(await res.json());
      if (media.length > 0) return media;
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }
  }
  throw Object.assign(new Error(reached ? 'Sin vídeos ni fotos' : 'Sin conexión'), {
    code: reached ? 'no-media' : 'network',
  });
}

/**
 * Descarga un medio como Blob avisando del progreso (0–1, o null si no se sabe el tamaño).
 */
export async function downloadMedia(url, { fetchImpl = globalThis.fetch, onProgress, signal } = {}) {
  // video.twimg.com responde 403 si la petición lleva Referer de otra web.
  const res = await fetchImpl(url, { signal, referrerPolicy: 'no-referrer' });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: 'network' });
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body?.getReader) return res.blob();
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress?.(total ? Math.min(received / total, 1) : null);
  }
  return new Blob(chunks, { type: res.headers.get('content-type') || '' });
}

/** Nombre de archivo: `x-1849…-2.mp4` (posición desde 1). */
export function mediaFileName(tweetId, index, type) {
  return `x-${tweetId}-${index}.${type === 'photo' ? 'jpg' : 'mp4'}`;
}

export const mediaMime = (type) => (type === 'photo' ? 'image/jpeg' : 'video/mp4');
