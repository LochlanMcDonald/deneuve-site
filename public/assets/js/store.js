/**
 * The standalone storefront pages (/tech, /quran). They share this domain
 * with the Deneuve site but none of its code, so this file imports nothing.
 *
 * The page says which products it wants with data-store on its grid, and they
 * come from /api/store/<name>. Each one is paid for through its own
 * payment link. Text is always set with textContent, and image and payment
 * URLs are checked before they are used.
 */

const grid = document.getElementById('productGrid');
const store = grid?.dataset.store || '';

/** A payment link leaves the site, so only https is ever rendered. */
function httpsUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/** Images are either our own files or https URLs. */
function imageUrl(value) {
  const raw = String(value || '').trim();
  if (/^\/(?!\/)/.test(raw)) return raw;
  return httpsUrl(raw);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function money(value, currency) {
  try {
    return new Intl.NumberFormat('en-CA', { style: 'currency', currency }).format(value);
  } catch {
    return `$${Number(value).toFixed(2)}`;
  }
}

function state(title, body) {
  const wrap = el('div', 'state');
  wrap.append(el('h2', '', title), el('p', '', body));
  return wrap;
}

function blank(title) {
  return el('div', 'item__blank', (title.trim()[0] || '?').toUpperCase());
}

/** The main photo, plus a row of thumbnails when there is more than one. */
function gallery(item) {
  const wrap = el('div', 'item__gallery');
  const media = el('div', 'item__media');
  wrap.append(media);

  if (!item.images.length) {
    media.append(blank(item.title));
    return wrap;
  }

  const main = el('img');
  main.src = item.images[0];
  main.alt = item.title;
  main.decoding = 'async';
  main.addEventListener('error', () => main.replaceWith(blank(item.title)), { once: true });
  media.append(main);

  if (item.images.length < 2) return wrap;

  const thumbs = el('div', 'item__thumbs');
  thumbs.setAttribute('role', 'group');
  thumbs.setAttribute('aria-label', `Photos of ${item.title}`);

  item.images.forEach((src, i) => {
    const btn = el('button', 'item__thumb');
    btn.type = 'button';
    btn.setAttribute('aria-label', `Photo ${i + 1} of ${item.images.length}`);
    btn.setAttribute('aria-pressed', String(i === 0));

    const img = el('img');
    img.src = src;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    btn.append(img);

    btn.addEventListener('click', () => {
      main.src = src;
      [...thumbs.children].forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    });
    thumbs.append(btn);
  });

  wrap.append(thumbs);
  return wrap;
}

function metaRow(label, value) {
  const row = el('div');
  row.append(el('dt', '', label), el('dd', '', value));
  return row;
}

function card(item, currency) {
  const node = el('article', 'item');

  const body = el('div', 'item__body');
  body.append(el('h2', 'item__title', item.title));
  if (item.description) body.append(el('p', 'item__desc', item.description));

  if (item.features.length) {
    const list = el('ul', 'item__features');
    item.features.forEach((feature) => list.append(el('li', '', feature)));
    body.append(list);
  }

  const meta = el('dl', 'item__meta');
  if (item.options.length) {
    const row = el('div');
    const list = el('ul', 'item__options');
    item.options.forEach((opt) => {
      const chip = el('li', opt.available ? 'opt' : 'opt opt--off', opt.name);
      // Greyed out and struck through on screen; said in words for screen readers.
      if (!opt.available) chip.append(el('span', 'sr', ' (not available)'));
      list.append(chip);
    });
    const dd = el('dd');
    dd.append(list);
    row.append(el('dt', '', 'Options'), dd);
    meta.append(row);
  }
  if (meta.children.length) body.append(meta);

  const foot = el('div', 'item__foot');
  // No price on file: the buyer sees it at checkout, so the button stands alone.
  if (item.price !== null) foot.append(el('p', 'item__price', money(item.price, currency)));

  let action;
  if (item.available && item.checkoutUrl) {
    action = el('a', 'btn', 'Buy');
    action.href = item.checkoutUrl;
    action.rel = 'noopener';
    action.setAttribute('aria-label', `Buy ${item.title}`);
  } else {
    action = el('button', 'btn', item.available ? 'Coming soon' : 'Sold out');
    action.type = 'button';
    action.disabled = true;
  }
  foot.append(action);

  body.append(foot);
  node.append(gallery(item), body);
  return node;
}

async function load() {
  grid.setAttribute('aria-busy', 'true');
  grid.replaceChildren(el('div', 'ghost'), el('div', 'ghost'));

  try {
    const res = await fetch(`/api/store/${encodeURIComponent(store)}`, {
      headers: { accept: 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const currency = data.currency || 'CAD';
    const items = (Array.isArray(data.items) ? data.items : [])
      .map((it) => ({
        title: String(it.title ?? ''),
        description: String(it.description ?? ''),
        price: Number.isFinite(it.price) ? it.price : null,
        images: (Array.isArray(it.images) ? it.images : []).map(imageUrl).filter(Boolean),
        features: Array.isArray(it.features) ? it.features.map(String) : [],
        options: (Array.isArray(it.options) ? it.options : [])
          .map((o) => ({ name: String(o?.name ?? ''), available: o?.available !== false }))
          .filter((o) => o.name),
        checkoutUrl: httpsUrl(it.checkoutUrl),
        available: it.available !== false,
      }))
      .filter((it) => it.title);

    if (!items.length) {
      grid.replaceChildren(state('Nothing here yet', 'Check back soon.'));
      return;
    }
    // One product gets the whole width, laid out as a product page.
    grid.classList.toggle('grid--solo', items.length === 1);
    grid.replaceChildren(...items.map((it) => card(it, currency)));
  } catch (err) {
    console.error('[store] could not load:', err);
    const block = state('Something went wrong', 'The products did not load.');
    const retry = el('button', 'btn', 'Try again');
    retry.type = 'button';
    retry.addEventListener('click', load);
    block.append(retry);
    grid.replaceChildren(block);
  } finally {
    grid.setAttribute('aria-busy', 'false');
  }
}

if (grid && store) load();
