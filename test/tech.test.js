'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { getProducts, toPublic } = require('../src/tech');
const { createApp, PUBLIC_DIR } = require('../src/app');

const FIXTURE = path.join(__dirname, 'fixtures', 'tech.json');

test('only published entries with a title and a real price are listed', async () => {
  const items = await getProducts(FIXTURE);
  assert.deepEqual(items.map((it) => it.id), ['sample-one', 'sample-two']);
});

test('supplier details never reach the public listing', async () => {
  const items = await getProducts(FIXTURE);
  const body = JSON.stringify(items);
  assert.doesNotMatch(body, /supplier/i);
  assert.doesNotMatch(body, /9\.5/);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    'available', 'checkoutUrl', 'description', 'features', 'id',
    'imageUrl', 'images', 'options', 'price', 'title',
  ]);
});

test('unsafe image and payment links are dropped', async () => {
  const [one, two] = await getProducts(FIXTURE);
  assert.deepEqual(one.images, ['/assets/img/mark-small.png', 'https://img.example.test/one.jpg']);
  assert.equal(one.imageUrl, '/assets/img/mark-small.png');
  assert.equal(one.checkoutUrl, 'https://pay.example.test/one');
  assert.equal(two.checkoutUrl, '');
  assert.equal(two.available, false);
});

test('blank options and features are removed', async () => {
  const [one, two] = await getProducts(FIXTURE);
  assert.deepEqual(one.options, [
    { name: 'Small', available: true },
    { name: 'Medium', available: false },
  ]);
  assert.deepEqual(one.features, ['First point', 'Second point']);
  assert.deepEqual(two.features, []);
});

test('a protocol-relative image is not treated as one of our own files', () => {
  const item = toPublic({ published: true, title: 'X', price: 5, images: ['//evil.example.test/x.png'] });
  assert.deepEqual(item.images, []);
});

test('a missing product file means an empty page, not an error', async () => {
  assert.deepEqual(await getProducts(path.join(__dirname, 'fixtures', 'nope.json')), []);
});

test('the product file that ships is valid and only lists finished entries', async () => {
  const items = await getProducts();
  for (const item of items) {
    assert.ok(item.title);
    assert.ok(item.price > 0);
    // Every photo we host ourselves has to exist on disk.
    for (const image of item.images.filter((src) => src.startsWith('/'))) {
      assert.ok(fs.existsSync(path.join(PUBLIC_DIR, image)), `missing ${image}`);
    }
  }
});

test('GET /api/tech and the page itself are served', async () => {
  const server = createApp({ quiet: true }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const api = await fetch(`${base}/api/tech`);
    assert.equal(api.status, 200);
    const body = await api.json();
    assert.ok(Array.isArray(body.items));
    assert.equal(body.count, body.items.length);
    assert.equal(body.currency, 'CAD');

    const page = await fetch(`${base}/tech`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<title>Tech<\/title>/);
    // A separate storefront: it must not pull in the Deneuve site's assets.
    assert.doesNotMatch(html, /Deneuve|styles\.css|main\.js|mark-small/);
    assert.match(html, /id="productGrid"/);
  } finally {
    server.close();
  }
});
