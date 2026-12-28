/**
 * The Extension page. A standalone storefront that shares this domain with
 * the Deneuve site but none of its code, so this file imports nothing.
 *
 * Products come from /api/extension. Each one is paid for through its own
 * payment link. Text is always set with textContent, and image and payment
 * URLs are checked before they are used.
 */

const grid = document.getElementById('extensionGrid');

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

function metaRow(label, value) {
  const row = el('div');
  row.append(el('dt', '', label), el('dd', '', value));
  return row;
}

function card(item, currency) {
  const node = el('article', 'item');

  const media = el('div', 'item__media');
  if (item.imageUrl) {
    const img = el('img');
    img.src = item.imageUrl;
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.replaceWith(blank(item.title)), { once: true });
    media.append(img);
  } else {
    media.append(blank(item.title));
  }

  const body = el('div', 'item__body');
  body.append(el('h2', 'item__title', item.title));
  if (item.description) body.append(el('p', 'item__desc', item.description));

  const meta = el('dl', 'item__meta');
  if (item.options.length) meta.append(metaRow('Options', item.options.join(', ')));
  if (item.delivery) meta.append(metaRow('Delivery', item.delivery));
  if (meta.children.length) body.append(meta);

  const foot = el('div', 'item__foot');
  foot.append(el('p', 'item__price', money(item.price, currency)));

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
  node.append(media, body);
  return node;
}

async function load() {
  grid.setAttribute('aria-busy', 'true');
  grid.replaceChildren(el('div', 'ghost'), el('div', 'ghost'));

  try {
    const res = await fetch('/api/extension', { headers: { accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const currency = data.currency || 'CAD';
    const items = (Array.isArray(data.items) ? data.items : [])
      .map((it) => ({
        title: String(it.title ?? ''),
        description: String(it.description ?? ''),
        price: Number(it.price),
        imageUrl: imageUrl(it.imageUrl),
        options: Array.isArray(it.options) ? it.options.map(String) : [],
        delivery: String(it.delivery ?? ''),
        checkoutUrl: httpsUrl(it.checkoutUrl),
        available: it.available !== false,
      }))
      .filter((it) => it.title && Number.isFinite(it.price));

    if (!items.length) {
      grid.replaceChildren(state('Nothing here yet', 'Check back soon.'));
      return;
    }
    grid.replaceChildren(...items.map((it) => card(it, currency)));
  } catch (err) {
    console.error('[extension] could not load:', err);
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

if (grid) load();
