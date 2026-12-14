import { parseImageUrl, fetchImage } from './imagelink.js';
import { saveToPhotos } from './share.js';

const NOT_IMAGE =
  'Ese enlace no lleva a una imagen. Copia la dirección de la imagen misma (suele terminar en .jpg, .png o .webp).';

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

  async function search() {
    const text = input.value.trim();
    clear();
    if (!text) return;
    const url = parseImageUrl(text);
    if (!url) {
      say('Eso no parece un enlace. Debe empezar por https://', true);
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    say('Descargando…');
    try {
      const file = await fetchImage(url, { signal });
      if (signal.aborted) return;
      showFile(file);
    } catch (err) {
      if (signal.aborted || err?.name === 'AbortError') return;
      if (err?.code === 'blocked') showDirect(url, signal);
      else say(NOT_IMAGE, true);
    }
  }

  function showFile(file) {
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'button primary';
    save.textContent = 'Guardar foto';
    // iOS solo abre la hoja Compartir justo tras un toque.
    save.addEventListener('click', () => saveFile(file));
    result.replaceChildren(picture(objectUrl(file)), save);
    say('Imagen lista');
  }

  // El sitio no deja leer el archivo, pero casi siempre sí mostrarlo.
  function showDirect(url, signal) {
    const img = picture(url);
    img.addEventListener('load', () => {
      if (!signal.aborted) say('Este sitio no deja descargarla directo. Mantén pulsada la imagen y elige Guardar en Fotos.');
    });
    img.addEventListener('error', () => {
      if (signal.aborted) return;
      result.replaceChildren();
      say(`No se pudo abrir. Revisa tu conexión. ${NOT_IMAGE}`, true);
    });
    result.replaceChildren(img);
  }

  async function saveFile(file) {
    const outcome = await saveToPhotos([file]);
    if (outcome === 'shared') say('Guardado');
    else if (outcome === 'unsupported') {
      // Navegadores sin hoja Compartir (PC): descarga normal.
      const a = document.createElement('a');
      a.href = objectUrl(file);
      a.download = file.name;
      a.click();
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    input.blur();
    search();
  });

  $('img-paste').addEventListener('click', async () => {
    try {
      input.value = await navigator.clipboard.readText();
      search();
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
