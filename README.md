# Genmage

PWA para iPhone: eliges un vídeo de tu galería, la app saca sus mejores momentos como fotos de alta calidad, los ves en un carrusel y guardas en Fotos solo los que marques. Todo ocurre en el teléfono; el vídeo no se sube a ningún sitio.

- Diseño: [`docs/superpowers/specs/2026-11-16-genmage-design.md`](docs/superpowers/specs/2026-11-16-genmage-design.md)
- Plan: [`docs/superpowers/plans/2026-11-16-genmage.md`](docs/superpowers/plans/2026-11-16-genmage.md)

## Cuántas fotos salen

10 por cada minuto de vídeo, redondeando hacia arriba (hasta 1:00 → 10, hasta 2:00 → 20…), con tope de 100 y como máximo una por segundo. La duración se redondea al segundo más cercano.

## Descargar de X

En la pantalla de inicio, **Descargar de X** guarda en Fotos los vídeos, GIFs y fotos de un post de X (Twitter):

1. En X toca Compartir → **Copiar enlace**.
2. En Genmage toca **Descargar de X** → **Pegar**.
3. Toca **Descargar** en lo que quieras y después **Guardar vídeo** / **Guardar foto** (en la hoja Compartir elige *Guardar vídeo* o *Guardar imagen*).
4. Con un vídeo también puedes tocar **Sacar fotos** para pasarlo directamente por Genmage.

Funciona sin servidor: la app consulta las APIs públicas de [FxTwitter](https://github.com/FxEmbed/FxEmbed) (y [vxTwitter](https://github.com/dylanpdx/BetterTwitFix) si la primera falla), y descarga el archivo directamente de los servidores de X. Solo funciona con posts públicos. Instagram no lo permite desde una web, así que no está incluido.

También se puede abrir con el enlace ya puesto: `https://rafita2513.github.io/Genmage/?url=ENLACE_DEL_POST` (útil para un Atajo de iOS).

## Descargar imágenes de links

En la pantalla de inicio, **Descargar imágenes de links** guarda en Fotos las imágenes de una lista de enlaces directos (JPG, PNG, GIF, WebP, AVIF o HEIC), hasta 50 cada vez:

1. Copia la dirección de cada imagen (no la de la página donde aparece).
2. Toca **Descargar imágenes de links** y pega los enlaces, uno por línea.
3. Toca **Descargar**, después **Guardar las fotos** y en la hoja Compartir elige *Guardar imágenes*.

Algunos sitios no permiten que otra web lea sus archivos. Esas imágenes se muestran en la lista pero no entran en el botón de guardar: mantén pulsada cada una y elige *Guardar en Fotos*.

## Recorte de bordes negros

En la pantalla de inicio, la casilla **Recortar bordes negros** (activada por defecto) detecta las franjas negras de las grabaciones de pantalla y recorta las fotos a la zona útil. Si el vídeo no tiene franjas, no recorta nada. Desactívala para obtener siempre el fotograma completo.

## Probar en el PC

```bash
npm test
```

```bash
npm run serve
```

`npm run serve` sirve la app en <http://localhost:8080>. Para la prueba de humo con navegador (Playwright):

```bash
npm run e2e
```

Si Playwright no encuentra su Chromium, indica uno con la variable `CHROMIUM_PATH`.

## Publicar

La app es un sitio estático: basta subir esta carpeta (sin `node_modules`, `docs` ni `tests`) a un hosting con **HTTPS**; sin HTTPS, iOS no permite compartir archivos. Opciones gratuitas: GitHub Pages o Cloudflare Pages.

Cada vez que cambies un archivo de la app, sube `CACHE_VERSION` en `sw.js` para que los móviles descarguen la versión nueva.

URL publicada (GitHub Pages, rama `main`): <https://rafita2513.github.io/Genmage/>

## Instalar en el iPhone y comprobarla

1. Abre la URL en **Safari**.
2. Toca Compartir → **Añadir a pantalla de inicio**, y abre la app desde el icono.
3. Elige un vídeo de unos 30 s: deben salir 10 fotos y el botón debe decir "Guardar 0 fotos" (desactivado).
4. Marca 3 fotos y toca "Guardar 3 fotos": en la hoja Compartir elige **Guardar imágenes** y comprueba en Fotos que están a la resolución del vídeo.
5. Repite con un vídeo **vertical**: las fotos deben salir en vertical.
6. Repite con un vídeo de más de 2 minutos: 30 fotos o más, sin que la app se recargue.
7. Abre la hoja Compartir y ciérrala sin guardar: el carrusel debe seguir ahí.

Si algo falla, anota qué vídeo (duración, vertical u horizontal) y qué pasó.
