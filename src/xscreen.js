import {
  fetchTweetMedia,
  downloadMedia,
  parseTweetUrl,
  isInstagramUrl,
  mediaFileName,
  mediaMime,
} from './xmedia.js';
import { saveToPhotos } from './share.js';

const LABEL = { video: 'Vídeo', gif: 'GIF', photo: 'Foto' };
const ERRORS = {
  'bad-url': 'Ese enlace no es de un post de X. Cópialo desde Compartir → Copiar enlace.',
  'no-media': 'Ese post no tiene vídeos ni fotos (o es privado o se borró).',
  network: 'No se pudo conectar. Revisa tu conexión e inténtalo otra vez.',
};

/**
 * Pantalla "Descargar de X".
 * @param {{ show: (name: string) => void, onExtractPhotos: (file: File) => void }} deps
 */
export function setupXScreen({ show, onExtractPhotos }) {
  const $ = (id) => document.getElementById(id);
  const form = $('xdl-form');
  const input = $('xdl-url');
  const status = $('xdl-status');
  const list = $('xdl-list');
  let controller = null;
  let objectUrls = [];

  function say(text, isError = false) {
    status.textContent = text;
    status.classList.toggle('error', isError);
  }

  function clear() {
    controller?.abort();
    controller = null;
    for (const u of objectUrls) URL.revokeObjectURL(u);
    objectUrls = [];
    list.replaceChildren();
    say('');
  }

  async function search() {
    const text = input.value.trim();
    clear();
    if (!text) return;
    if (isInstagramUrl(text)) {
      say('Instagram no deja descargar desde una web. Por ahora solo funciona con X.', true);
      return;
    }
    if (!parseTweetUrl(text)) {
      say(ERRORS['bad-url'], true);
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    say('Buscando…');
    try {
      const media = await fetchTweetMedia(text, { signal });
      if (signal.aborted) return;
      const { id } = parseTweetUrl(text);
      say(media.length === 1 ? '1 archivo encontrado' : `${media.length} archivos encontrados`);
      media.forEach((m, i) => list.append(card(m, i + 1, id, signal)));
    } catch (err) {
      if (signal.aborted || err?.name === 'AbortError') return;
      say(ERRORS[err?.code] ?? ERRORS.network, true);
    }
  }

  function card(m, index, tweetId, signal) {
    const el = document.createElement('article');
    el.className = 'xcard';

    if (m.thumb) {
      const img = document.createElement('img');
      img.className = 'xthumb';
      img.src = m.thumb;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.loading = 'lazy';
      el.append(img);
    }

    const info = document.createElement('div');
    info.className = 'xinfo';
    const title = document.createElement('strong');
    title.textContent = `${LABEL[m.type]} ${index}`;
    const meta = document.createElement('span');
    meta.textContent = m.width && m.height ? `${m.width}×${m.height}` : '';
    info.append(title, meta);

    const bar = document.createElement('progress');
    bar.max = 1;
    bar.hidden = true;

    const actions = document.createElement('div');
    actions.className = 'xactions';
    const get = button('Descargar', 'primary');
    actions.append(get);

    let file = null;

    get.addEventListener('click', async () => {
      get.disabled = true;
      get.textContent = 'Descargando…';
      bar.hidden = false;
      bar.removeAttribute('value');
      try {
        const blob = await downloadMedia(m.url, {
          signal,
          onProgress: (p) => (p == null ? bar.removeAttribute('value') : (bar.value = p)),
        });
        file = new File([blob], mediaFileName(tweetId, index, m.type), { type: mediaMime(m.type) });
        bar.hidden = true;
        // iOS solo abre la hoja Compartir justo tras un toque, por eso guardar es un segundo botón.
        const save = button(m.type === 'photo' ? 'Guardar foto' : 'Guardar vídeo', 'primary');
        save.addEventListener('click', () => saveFile(file));
        const items = [save];
        if (m.type !== 'photo') {
          const extract = button('Sacar fotos');
          extract.addEventListener('click', () => onExtractPhotos(file));
          items.push(extract);
        }
        actions.replaceChildren(...items);
      } catch (err) {
        if (signal.aborted || err?.name === 'AbortError') return;
        bar.hidden = true;
        get.disabled = false;
        get.textContent = 'Reintentar';
        say('No se pudo descargar ese archivo. Inténtalo otra vez.', true);
      }
    });

    el.append(info, bar, actions);
    return el;
  }

  async function saveFile(file) {
    const outcome = await saveToPhotos([file]);
    if (outcome === 'shared') say('Guardado');
    else if (outcome === 'unsupported') {
      // Navegadores sin hoja Compartir (PC): descarga normal.
      const url = URL.createObjectURL(file);
      objectUrls.push(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
    }
  }

  function button(text, kind = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `button ${kind}`.trim();
    b.textContent = text;
    return b;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    input.blur();
    search();
  });

  $('xdl-paste').addEventListener('click', async () => {
    try {
      input.value = await navigator.clipboard.readText();
      search();
    } catch {
      input.focus();
      say('Mantén pulsado el cuadro y elige Pegar.');
    }
  });

  $('open-x').addEventListener('click', () => show('xdl'));
  $('xdl-back').addEventListener('click', () => {
    clear();
    input.value = '';
    show('home');
  });

  return {
    /** Abre la pantalla, opcionalmente con un enlace ya puesto. */
    open(prefill) {
      show('xdl');
      if (prefill) {
        input.value = prefill;
        search();
      }
    },
  };
}
