import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImageUrls, uniqueName, sniffImage, imageFileName, fetchImage } from '../../src/imagelink.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]);
const response = (bytes) => async () => ({
  ok: true,
  headers: new Headers(),
  blob: async () => new Blob([bytes]),
});

test('parseImageUrls saca la lista, sin repetidos y en https', () => {
  assert.deepEqual(parseImageUrls('1. http://a.com/f.jpg\n2. https://a.com/g.png,https://a.com/f.jpg;'), [
    'https://a.com/f.jpg',
    'https://a.com/g.png',
  ]);
  assert.deepEqual(parseImageUrls('https://a.com/p?u=https://b.com/x.jpg'), ['https://a.com/p?u=https://b.com/x.jpg']);
  assert.deepEqual(parseImageUrls('hola'), []);
  assert.deepEqual(parseImageUrls(''), []);
});

test('uniqueName no repite nombres', () => {
  const used = new Set();
  assert.deepEqual(['a.jpg', 'a.jpg', 'a.jpg'].map((n) => uniqueName(n, used)), ['a.jpg', 'a-2.jpg', 'a-3.jpg']);
});

test('sniffImage reconoce los formatos y rechaza HTML', () => {
  const of = (text) => sniffImage(new TextEncoder().encode(text))?.ext ?? null;
  assert.equal(sniffImage(PNG).ext, 'png');
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).ext, 'jpg');
  assert.equal(of('GIF89a'), 'gif');
  assert.equal(of('RIFF0000WEBP'), 'webp');
  assert.equal(of('0000ftypavif'), 'avif');
  assert.equal(of('0000ftypheic'), 'heic');
  assert.equal(of('<!doctype html>'), null);
});

test('imageFileName usa el nombre del enlace', () => {
  assert.equal(imageFileName('https://a.com/x/mi%20foto.jpeg?w=2', 'jpg'), 'mi-20foto.jpg');
  assert.equal(imageFileName('https://a.com/', 'png'), 'imagen.png');
});

test('fetchImage devuelve un archivo con el tipo real', async () => {
  const file = await fetchImage('https://a.com/f.jpg', { fetchImpl: response(PNG) });
  assert.equal(file.name, 'f.png');
  assert.equal(file.type, 'image/png');
  assert.equal(file.size, PNG.length);
});

test('fetchImage: errores con código y cancelación', async () => {
  await assert.rejects(fetchImage('https://a.com/p', { fetchImpl: response('<html></html>') }), { code: 'not-image' });
  const fail = (err) => async () => {
    throw err;
  };
  await assert.rejects(fetchImage('https://a.com/f', { fetchImpl: fail(new TypeError('CORS')) }), { code: 'blocked' });
  await assert.rejects(fetchImage('https://a.com/f', { fetchImpl: fail(new DOMException('x', 'AbortError')) }), {
    name: 'AbortError',
  });
});
