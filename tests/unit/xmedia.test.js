import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTweetUrl,
  isInstagramUrl,
  fromFx,
  fromVx,
  fetchTweetMedia,
  downloadMedia,
  mediaFileName,
  mediaMime,
} from '../../src/xmedia.js';

test('parseTweetUrl reconoce enlaces de x.com y twitter.com', () => {
  assert.deepEqual(parseTweetUrl('https://x.com/nasa/status/123456'), { user: 'nasa', id: '123456' });
  assert.deepEqual(parseTweetUrl('https://twitter.com/a_b/status/99?s=20&t=xyz'), { user: 'a_b', id: '99' });
  assert.deepEqual(parseTweetUrl('https://mobile.twitter.com/a/status/7/photo/1'), { user: 'a', id: '7' });
  assert.deepEqual(parseTweetUrl('https://www.x.com/a/status/7/video/1'), { user: 'a', id: '7' });
  assert.deepEqual(parseTweetUrl('https://fxtwitter.com/a/status/8'), { user: 'a', id: '8' });
  assert.deepEqual(parseTweetUrl('https://twitter.com/i/web/status/5'), { user: 'i', id: '5' });
});

test('parseTweetUrl encuentra el enlace dentro de un texto compartido', () => {
  assert.deepEqual(parseTweetUrl('Mira esto https://x.com/u/status/42 jaja'), { user: 'u', id: '42' });
});

test('parseTweetUrl rechaza lo que no es un post de X', () => {
  assert.equal(parseTweetUrl(''), null);
  assert.equal(parseTweetUrl('hola'), null);
  assert.equal(parseTweetUrl('https://x.com/nasa'), null);
  assert.equal(parseTweetUrl('https://x.com/nasa/status/abc'), null);
  assert.equal(parseTweetUrl('https://evil.com/a/status/1'), null);
  assert.equal(parseTweetUrl('https://notx.com/a/status/1'), null);
  assert.equal(parseTweetUrl('https://www.instagram.com/reel/abc/'), null);
});

test('isInstagramUrl', () => {
  assert.equal(isInstagramUrl('https://www.instagram.com/reel/abc/'), true);
  assert.equal(isInstagramUrl('https://x.com/a/status/1'), false);
});

const FX = {
  code: 200,
  tweet: {
    media: {
      all: [
        { type: 'photo', url: 'https://pbs.twimg.com/a.jpg?name=orig', width: 800, height: 600 },
        { type: 'video', url: 'https://video.twimg.com/v.mp4', thumbnail_url: 'https://pbs.twimg.com/t.jpg', width: 720, height: 1280 },
        { type: 'gif', url: 'https://video.twimg.com/g.mp4', thumbnail_url: 'https://pbs.twimg.com/g.jpg' },
      ],
    },
  },
};

const VX = {
  media_extended: [
    { type: 'image', url: 'https://pbs.twimg.com/a.jpg', size: { width: 800, height: 600 } },
    { type: 'video', url: 'https://video.twimg.com/v.mp4', thumbnail_url: 'https://pbs.twimg.com/t.jpg', size: { width: 720, height: 1280 } },
  ],
};

test('fromFx convierte la respuesta de FxTwitter', () => {
  assert.deepEqual(fromFx(FX), [
    { type: 'photo', url: 'https://pbs.twimg.com/a.jpg?name=orig', thumb: 'https://pbs.twimg.com/a.jpg?name=orig', width: 800, height: 600 },
    { type: 'video', url: 'https://video.twimg.com/v.mp4', thumb: 'https://pbs.twimg.com/t.jpg', width: 720, height: 1280 },
    { type: 'gif', url: 'https://video.twimg.com/g.mp4', thumb: 'https://pbs.twimg.com/g.jpg', width: null, height: null },
  ]);
  assert.deepEqual(fromFx({}), []);
});

test('fromVx convierte la respuesta de vxTwitter', () => {
  assert.deepEqual(fromVx(VX), [
    { type: 'photo', url: 'https://pbs.twimg.com/a.jpg', thumb: 'https://pbs.twimg.com/a.jpg', width: 800, height: 600 },
    { type: 'video', url: 'https://video.twimg.com/v.mp4', thumb: 'https://pbs.twimg.com/t.jpg', width: 720, height: 1280 },
  ]);
  assert.deepEqual(fromVx({ media_extended: [] }), []);
});

const json = (body, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body });

test('fetchTweetMedia usa FxTwitter si responde', async () => {
  const calls = [];
  const fetchImpl = async (url) => (calls.push(url), json(FX));
  const media = await fetchTweetMedia('https://x.com/u/status/1', { fetchImpl });
  assert.equal(media.length, 3);
  assert.deepEqual(calls, ['https://api.fxtwitter.com/u/status/1']);
});

test('fetchTweetMedia recurre a vxTwitter si FxTwitter falla', async () => {
  const fetchImpl = async (url) => (url.includes('fxtwitter') ? json(null, false) : json(VX));
  const media = await fetchTweetMedia('https://x.com/u/status/1', { fetchImpl });
  assert.equal(media.length, 2);
});

test('fetchTweetMedia recurre a vxTwitter si FxTwitter lanza error de red', async () => {
  const fetchImpl = async (url) => {
    if (url.includes('fxtwitter')) throw new TypeError('Failed to fetch');
    return json(VX);
  };
  assert.equal((await fetchTweetMedia('https://x.com/u/status/1', { fetchImpl })).length, 2);
});

test('fetchTweetMedia: errores con código', async () => {
  await assert.rejects(fetchTweetMedia('hola', { fetchImpl: async () => json(FX) }), { code: 'bad-url' });
  await assert.rejects(
    fetchTweetMedia('https://x.com/u/status/1', { fetchImpl: async () => json({ tweet: { media: { all: [] } } }) }),
    { code: 'no-media' },
  );
  await assert.rejects(
    fetchTweetMedia('https://x.com/u/status/1', {
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    }),
    { code: 'network' },
  );
});

test('fetchTweetMedia deja pasar la cancelación', async () => {
  const fetchImpl = async () => {
    throw new DOMException('x', 'AbortError');
  };
  await assert.rejects(fetchTweetMedia('https://x.com/u/status/1', { fetchImpl }), { name: 'AbortError' });
});

test('downloadMedia junta los trozos y avisa del progreso', async () => {
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array([1, 2]));
      c.enqueue(new Uint8Array([3, 4]));
      c.close();
    },
  });
  const headers = new Headers({ 'content-length': '4', 'content-type': 'video/mp4' });
  const progress = [];
  const blob = await downloadMedia('u', {
    fetchImpl: async () => ({ ok: true, headers, body }),
    onProgress: (p) => progress.push(p),
  });
  assert.equal(blob.size, 4);
  assert.equal(blob.type, 'video/mp4');
  assert.deepEqual(progress, [0.5, 1]);
});

test('downloadMedia pide sin Referer (X lo rechaza con 403)', async () => {
  let options;
  await downloadMedia('u', {
    fetchImpl: async (_url, opts) => ((options = opts), { ok: true, headers: new Headers(), blob: async () => new Blob() }),
  });
  assert.equal(options.referrerPolicy, 'no-referrer');
});

test('downloadMedia falla si la respuesta no es correcta', async () => {
  await assert.rejects(
    downloadMedia('u', { fetchImpl: async () => ({ ok: false, status: 404, headers: new Headers() }) }),
    { code: 'network' },
  );
});

test('mediaFileName y mediaMime', () => {
  assert.equal(mediaFileName('123', 2, 'video'), 'x-123-2.mp4');
  assert.equal(mediaFileName('123', 1, 'gif'), 'x-123-1.mp4');
  assert.equal(mediaFileName('123', 1, 'photo'), 'x-123-1.jpg');
  assert.equal(mediaMime('photo'), 'image/jpeg');
  assert.equal(mediaMime('video'), 'video/mp4');
});
