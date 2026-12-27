/**
 * The Extension page: new pieces that a supplier ships for us.
 *
 * These are not reserved through the basket like the vintage rail. Each one
 * is paid for online through its own payment link, because it is posted to
 * the buyer and never passes through the shop.
 */

import { $, money } from './util.js';
import { safeImageUrl, swatch, stateBlock, renderSkeletons } from './shop.js';

const grid = $('#extensionGrid');
let currency = 'CAD';

const setBusy = (busy) => grid?.setAttribute('aria-busy', String(busy));

/** Payment links leave the site, so only https ones are ever rendered. */
function safeCheckoutUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

async function load() {
  setBusy(true);
  renderSkeletons(2, grid);

  try {
    const res = await fetch('/api/extension', { headers: { accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    currency = data.currency || 'CAD';
    const items = (Array.isArray(data.items) ? data.items : []).map((it) => ({
      ...it,
      title: String(it.title ?? ''),
      imageUrl: safeImageUrl(it.imageUrl),
      checkoutUrl: safeCheckoutUrl(it.checkoutUrl),
      price: Number.isFinite(it.price) ? it.price : null,
      options: Array.isArray(it.options) ? it.options.map(String) : [],
    }));

    if (!items.length) {
      grid.replaceChildren(
        stateBlock('Nothing up yet', 'We are still setting this page up. Check back soon.')
      );
      return;
    }

    const frag = document.createDocumentFragment();
    items.forEach((item) => frag.append(buildCard(item)));
    grid.replaceChildren(frag);
  } catch (err) {
    console.error('[extension] could not load:', err);
    renderError();
  } finally {
    setBusy(false);
  }
}

function renderError() {
  const block = stateBlock('This page is stuck', 'We could not load these pieces just now.');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn--sm';
  retry.textContent = 'Try again';
  retry.addEventListener('click', load);
  block.append(retry);
  grid.replaceChildren(block);
}

function metaRow(label, value) {
  const row = document.createElement('div');
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  row.append(dt, dd);
  return row;
}

function buildCard(item) {
  const card = document.createElement('article');
  card.className = 'card card--ext';

  const media = document.createElement('div');
  media.className = 'card__media';
  if (item.imageUrl) {
    const img = document.createElement('img');
    img.src = item.imageUrl;
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.replaceWith(swatch(item.title)), { once: true });
    media.append(img);
  } else {
    media.append(swatch(item.title));
  }

  const badge = document.createElement('span');
  badge.className = 'card__badge';
  badge.textContent = 'New, not vintage';
  media.append(badge);

  const body = document.createElement('div');
  body.className = 'card__body';

  const title = document.createElement('h3');
  title.className = 'card__title';
  title.textContent = item.title;
  body.append(title);

  if (item.description) {
    const desc = document.createElement('p');
    desc.className = 'card__desc card__desc--full';
    desc.textContent = item.description;
    body.append(desc);
  }

  const meta = document.createElement('dl');
  meta.className = 'card__meta';
  if (item.options.length) meta.append(metaRow('Comes in', item.options.join(', ')));
  if (item.delivery) meta.append(metaRow('Delivery', item.delivery));
  if (meta.children.length) body.append(meta);

  const foot = document.createElement('div');
  foot.className = 'card__foot';

  const price = document.createElement('p');
  price.className = 'card__price';
  price.textContent = money(item.price, currency);

  let action;
  if (item.available && item.checkoutUrl) {
    action = document.createElement('a');
    action.href = item.checkoutUrl;
    action.rel = 'noopener';
    action.textContent = 'Buy';
    action.setAttribute('aria-label', `Buy ${item.title}`);
  } else {
    action = document.createElement('button');
    action.type = 'button';
    action.disabled = true;
    action.textContent = item.available ? 'Not on sale yet' : 'Sold out';
  }
  action.className = 'btn btn--sm';

  foot.append(price, action);
  body.append(foot);
  card.append(media, body);
  return card;
}

export function initExtension() {
  if (!grid) return;
  load();
}
