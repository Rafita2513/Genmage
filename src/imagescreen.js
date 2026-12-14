import { parseImageUrls, uniqueName, fetchImage } from './imagelink.js';
import { saveToPhotos } from './share.js';

const MAX_LINKS = 50;
const NOT_IMAGE = 'Este enlace no lleva a una imagen:';

/**
 * Pantalla "Descargar imagen".
 * @param {{ show: (name: string) => void }} deps
 */
export function setupImageScreen({ show }) {
  const $ = (id) => document.getElementById(id);
  const form = $('img-form');
  const input = $('img-url');
  const status = $('img-status');
  const result = $('img-result');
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
    result.replaceChildren();
    say('');
  }

  function objectUrl(file) {
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    return url;
  }

  function picture(src) {
    const img = document.createElement('img');
    img.className = 'xthumb';
    img.alt = 'Imagen del enlace';
    img.referrerPolicy = 'no-referrer';
    img.src = src;
    return img;
  }

  // Una tarjeta por enlace, con su número en la lista.
  function card(index) {
    const el = document.createElement('article');
    el.className = 'xcard';
    const title = document.createElement('strong');
    title.textContent = `Imagen ${index}`;
    const note = document.createElement('span');
    note.className = 'note';
    el.append(title, note);
    result.append(el);
    return { el, note };
  }

  async function search() {
    const all = parseImageUrls(input.value);
    clear();
    if (!input.value.trim()) return;
    if (all.length === 0) {
      say('No hay ningún enlace. Cada uno debe empezar por https://', true);
      return;
    }
    const urls = all.slice(0, MAX_LINKS);
    controller = new AbortController();
    const { signal } = controller;
    const files = [];
    const names = new Set();

    // De una en una para no llenar la memoria del teléfono.
    for (const [i, url] of urls.entries()) {
      say(`Descargando ${i + 1} de ${urls.length}…`);
      const { el, note } = card(i + 1);
      note.textContent = 'Descargando…';
      try {
        const file = await fetchImage(url, { signal });
        if (signal.aborted) return;
        const named = new File([file], uniqueName(file.name, names), { type: file.type });
        files.push(named);
        el.append(picture(objectUrl(named)));
        note.textContent = '';
      } catch (err) {
        if (signal.aborted || err?.name === 'AbortError') return;
        if (err?.code === 'blocked') {
          showDirect(el, note, url, signal);
        } else note.textContent = `${NOT_IMAGE} ${url}`;
      }
    }

    const parts = [`${files.length} de ${urls.length} listas`];
    if (files.length < urls.length) parts.push('revisa las demás en la lista');
    if (all.length > urls.length) parts.push(`solo se toman los primeros ${MAX_LINKS} enlaces`);
    say(`${parts.join(' · ')}.`);
    if (files.length > 0) result.prepend(saveButton(files));
  }

  function saveButton(files) {
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'button primary';
    save.textContent = files.length === 1 ? 'Guardar foto' : `Guardar las ${files.length} fotos`;
    // iOS solo abre la hoja Compartir justo tras un toque.
    save.addEventListener('click', () => saveFiles(files));
    return save;
  }

  // El sitio no deja leer el archivo, pero casi siempre sí mostrarlo.
  function showDirect(el, note, url, signal) {
    const img = picture(url);
    img.addEventListener('load', () => {
      if (!signal.aborted) note.textContent = 'Este sitio no deja descargarla directo. Mantén pulsada la imagen y elige Guardar en Fotos.';
    });
    img.addEventListener('error', () => {
      if (signal.aborted) return;
      img.remove();
      note.textContent = `No se pudo abrir: ${url}`;
    });
    note.textContent = 'Abriendo…';
    el.append(img);
  }

  async function saveFiles(files) {
    const outcome = await saveToPhotos(files);
    if (outcome === 'shared') say('Guardado');
    else if (outcome === 'unsupported') {
      // Navegadores sin hoja Compartir (PC): descarga normal.
      for (const file of files) {
        const a = document.createElement('a');
        a.href = objectUrl(file);
        a.download = file.name;
        a.click();
      }
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    input.blur();
    search();
  });

  $('img-paste').addEventListener('click', async () => {
    try {
      const pasted = (await navigator.clipboard.readText()).trim();
      input.value = [input.value.trim(), pasted].filter(Boolean).join('\n');
    } catch {
      input.focus();
      say('Mantén pulsado el cuadro y elige Pegar.');
    }
  });

  $('open-img').addEventListener('click', () => show('imgdl'));
  $('img-back').addEventListener('click', () => {
    clear();
    input.value = '';
    show('home');
  });

  return {
    /** Abre la pantalla, opcionalmente con un enlace ya puesto. */
    open(prefill) {
      show('imgdl');
      if (prefill) {
        input.value = prefill;
        search();
      }
    },
  };
}
