'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { getProducts, toPublic } = require('../src/stores');
const { createApp, PUBLIC_DIR } = require('../src/app');

const FIXTURES = path.join(__dirname, 'fixtures', 'stores');
const sample = () => getProducts('sample', FIXTURES);

test('only published entries with a title are listed', async () => {
  const items = await sample();
  assert.deepEqual(items.map((it) => it.id), ['sample-one', 'sample-two', 'no-price']);
});

test('a price may be left out, but a wrong one hides the entry', async () => {
  const items = await sample();
  assert.equal(items.find((it) => it.id === 'no-price').price, null);
  // "10" as a string and 0 are mistakes, not prices.
  assert.equal(items.find((it) => it.id === 'string-price'), undefined);
  assert.equal(items.find((it) => it.id === 'zero-price'), undefined);
});

test('supplier details never reach the public listing', async () => {
  const items = await sample();
  const body = JSON.stringify(items);
  assert.doesNotMatch(body, /supplier/i);
  assert.doesNotMatch(body, /9\.5/);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    'available', 'checkoutUrl', 'description', 'features', 'id',
    'imageUrl', 'images', 'options', 'price', 'title',
  ]);
});

test('unsafe image and payment links are dropped', async () => {
  const [one, two] = await sample();
  assert.deepEqual(one.images, ['/assets/img/mark-small.png', 'https://img.example.test/one.jpg']);
  assert.equal(one.imageUrl, '/assets/img/mark-small.png');
  assert.equal(one.checkoutUrl, 'https://pay.example.test/one');
  assert.equal(two.checkoutUrl, '');
  assert.equal(two.available, false);
});

test('blank options and features are removed', async () => {
  const [one, two] = await sample();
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

test('an unknown page name returns null', async () => {
  assert.equal(await getProducts('nope', FIXTURES), null);
});

test('a page name can never reach outside the product folder', async () => {
  for (const name of ['../stores/sample', '..', 'sample.json', 'Sample', '', 'a/b', '%2e%2e']) {
    assert.equal(await getProducts(name, FIXTURES), null, name);
  }
});

const PAGES = ['tech', 'quran'];

test('the product files that ship are valid, and every photo exists', async () => {
  for (const name of PAGES) {
    const items = await getProducts(name);
    assert.ok(Array.isArray(items), `${name} has no product file`);
    for (const item of items) {
      assert.ok(item.title);
      assert.ok(item.price === null || item.price > 0);
      assert.ok(item.images.length > 0, `${item.id} has no photo`);
      for (const image of item.images.filter((src) => src.startsWith('/'))) {
        assert.ok(fs.existsSync(path.join(PUBLIC_DIR, image)), `missing ${image}`);
      }
    }
  }
});

test('each page and its product list are served', async () => {
  const server = createApp({ quiet: true }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const name of PAGES) {
      const api = await fetch(`${base}/api/store/${name}`);
      assert.equal(api.status, 200);
      const body = await api.json();
      assert.ok(Array.isArray(body.items));
      assert.equal(body.count, body.items.length);
      assert.equal(body.currency, 'CAD');

      const page = await fetch(`${base}/${name}`);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, new RegExp(`data-store="${name}"`));
      // A separate storefront: it must not pull in the Deneuve site's assets.
      assert.doesNotMatch(html, /Deneuve|styles\.css|main\.js|mark-small/);
    }

    const missing = await fetch(`${base}/api/store/nope`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: 'Not found' });

    const sneaky = await fetch(`${base}/api/store/..%2F..%2Fpackage`);
    assert.equal(sneaky.status, 404);
  } finally {
    server.close();
  }
});
