'use strict';

const fs = require('fs/promises');
const config = require('./config');

/**
 * Tech: a separate storefront that shares this domain and server with
 * the Deneuve site, and nothing else. Its products are bought from a supplier
 * and shipped by them.
 *
 * The product list is a file we own (data/tech.json), edited by hand. Each entry carries private supplier details (where we buy
 * it, what it costs us) next to the public listing, so nothing is passed
 * through as-is: `toPublic` builds the customer-facing shape field by field.
 */

/** A payment link must be https. Anything else is dropped. */
function httpsUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/** Images are either files we host (/assets/...) or https URLs. */
function imageRef(value) {
  const raw = String(value ?? '').trim();
  if (/^\/(?!\/)/.test(raw)) return raw;
  return httpsUrl(raw);
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * An option is a size or colour. In the file it is either a plain string, or
 * `{ "name": "Black", "available": false }` to show it greyed out.
 */
function option(raw) {
  const name = text(typeof raw === 'string' ? raw : raw?.name);
  if (!name) return null;
  return { name, available: typeof raw === 'string' || raw.available !== false };
}

/**
 * Turns a stored entry into a public listing, or null if it is not ready.
 * An entry is only listed when it is marked published and has a title and a
 * real price, so a half-filled draft can never reach the page.
 */
function toPublic(raw) {
  if (!raw || raw.published !== true) return null;

  const title = text(raw.title);
  const price = raw.price;
  if (!title || typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;

  const images = (Array.isArray(raw.images) ? raw.images : []).map(imageRef).filter(Boolean);

  return {
    id: text(raw.id) || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    title,
    description: text(raw.description),
    features: (Array.isArray(raw.features) ? raw.features : []).map(text).filter(Boolean),
    price,
    images,
    imageUrl: images[0] || '',
    options: (Array.isArray(raw.options) ? raw.options : []).map(option).filter(Boolean),
    checkoutUrl: httpsUrl(raw.checkoutUrl),
    available: raw.available !== false,
  };
}

/** Reads the file fresh each time. It is tiny, and edits show up at once. */
async function getProducts(file = config.tech.file) {
  let body;
  try {
    body = await fs.readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const data = JSON.parse(body);
  const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
  return list.map(toPublic).filter(Boolean);
}

module.exports = { getProducts, toPublic };
