// The tappable body. drawBody shows front and back; drawPart zooms in on one body part.
import { BODY } from './body.js';
import { MUSCLES } from './muscles.js';

/** Body parts, which sides to show them from, and whether one limb fills the view. */
export const PARTS = {
  Chest: { sides: ['front'] },
  Shoulders: { sides: ['front', 'back'], single: true },
  Arms: { sides: ['front', 'back'], single: true },
  Core: { sides: ['front'] },
  Back: { sides: ['back'] },
  Legs: { sides: ['front', 'back'] },
};
const partOf = Object.fromEntries(MUSCLES.map(([id, , part]) => [id, part]));

/** The side each muscle is best seen and labelled from. */
const SEEN = {
  front: ['upperchest', 'chest', 'frontdelts', 'sidedelts', 'biceps', 'forearms', 'abs', 'obliques', 'hipflexors', 'quads', 'innerthighs', 'shins'],
  back: ['uppertraps', 'upperback', 'lats', 'lowerback', 'sidedelts', 'reardelts', 'triceps', 'forearms', 'glutes', 'sideglutes', 'hamstrings', 'calves'],
};
export const sideOf = (id, preferred) => (SEEN[preferred]?.includes(id) ? preferred : SEEN.front.includes(id) ? 'front' : 'back');

/** Color step for a muscle's planned weekly sets. */
export const level = (m) => (m.total >= 12 ? 'l3' : m.total >= 6 ? 'l2' : m.total ? 'l1' : m.help.length ? 'l0' : '');

function figure(side, levels, part) {
  const { width, outline, shapes } = BODY[side];
  const half = shapes.map(([id, d]) => {
    const on = id && (!part || partOf[id] === part);
    return `<path d="${d}" class="${on ? `m ${levels[id]}` : 'rest'}"${on ? ` data-m="${id}"` : ''}/>`;
  }).join('');
  return `<path class="outline" d="${outline}"/><g class="half">${half}</g>
    <g class="half" data-flip transform="translate(${width} 0) scale(-1 1)">${half}</g>`;
}

/** The muscle under a tap, or the closest one within a fingertip. */
function hit(ev) {
  for (const r of [0, 7, 14, 20]) {
    for (let a = 0; a < (r ? 8 : 1); a++) {
      const el = document.elementFromPoint(ev.clientX + r * Math.cos(a * Math.PI / 4), ev.clientY + r * Math.sin(a * Math.PI / 4));
      if (el?.dataset?.m && ev.currentTarget.contains(el)) {
        return { id: el.dataset.m, flip: !!el.closest('[data-flip]'), side: el.closest('[data-side]').dataset.side };
      }
    }
  }
  return null;
}

export function drawBody(root, levels, onPart) {
  root.innerHTML = `<svg viewBox="0 20 790 980" aria-hidden="true">
    <g data-side="front">${figure('front', levels)}</g>
    <g data-side="back" transform="translate(390 0)">${figure('back', levels)}</g></svg>`;
  $svg(root).addEventListener('click', (ev) => {
    const h = hit(ev);
    if (h) onPart(partOf[h.id], h.side, h.flip);
  });
}
const $svg = (root) => root.querySelector('svg');

/** A point that is really inside a shape, as near its middle as possible. */
function inside(path) {
  const b = path.getBBox();
  const p = $svg(document.querySelector('#map')).createSVGPoint();
  let best = null;
  for (let i = 0; i <= 10; i++) {
    for (let j = 0; j <= 10; j++) {
      p.x = b.x + (b.width * i) / 10;
      p.y = b.y + (b.height * j) / 10;
      const far = Math.hypot(i - 5, j - 5);
      if ((!best || far < best.far) && path.isPointInFill(p)) best = { x: p.x, y: p.y, far };
    }
  }
  return best ?? { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

const ROW = 52; // height of one label, big enough to tap

/** Spreads labels so none overlap, each as close to its muscle as it can be. */
function spread(labels, height) {
  labels.sort((a, b) => a.y - b.y);
  labels.forEach((l, i) => { l.top = Math.max(l.y, ROW / 2 + 4, i ? labels[i - 1].top + ROW : 0); });
  let floor = height - ROW / 2 - 4;
  for (const l of labels.toReversed()) { l.top = Math.min(l.top, floor); floor = l.top - ROW; }
}

/**
 * Zooms in on a body part. muscles is a list of { id, name, note }; zoom animates in from
 * the whole body. Returns a function that highlights one muscle, or none.
 */
export function drawPart(root, { part, side, flip, levels, muscles, zoom, onPick }) {
  const { single } = PARTS[part];
  const { width } = BODY[side];
  root.innerHTML = `<svg data-side="${side}" aria-hidden="true"><g class="figure">${figure(side, levels, part)}</g><g class="lines"></g></svg>`;
  const svg = $svg(root);
  const shown = muscles.filter((m) => SEEN[side].includes(m.id));
  const mirror = (x) => width - x;

  // What to fit: the labelled muscles, on one limb or on both halves.
  let box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of shown) {
    const shapes = [...svg.querySelectorAll(`.half:not([data-flip]) [data-m="${m.id}"]`)];
    let largest = 0;
    for (const s of shapes) {
      const b = s.getBBox();
      box = [Math.min(box[0], b.x), Math.min(box[1], b.y), Math.max(box[2], b.x + b.width), Math.max(box[3], b.y + b.height)];
      if (b.width * b.height > largest) { largest = b.width * b.height; m.shape = s; }
    }
    m.at = inside(m.shape);
  }
  let [x0, y0, x1, y1] = box;
  if (!single) [x0, x1] = [Math.min(x0, mirror(x1)), Math.max(x1, mirror(x0))];
  else if (flip) [x0, x1] = [mirror(x1), mirror(x0)];

  const W = root.clientWidth;
  const most = Math.min(460, Math.max(300, innerHeight * 0.52));
  const scale = Math.min((W - 2 * 84) / (x1 - x0), (most - 36) / (y1 - y0), 2.6);
  const H = Math.round(Math.min(most, Math.max(240, (y1 - y0) * scale + 110)));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.height = `${H}px`;
  const place = (x, y) => [(x - (x0 + x1) / 2) * scale + W / 2, (y - (y0 + y1) / 2) * scale + H / 2];

  const g = svg.querySelector('.figure');
  const [tx, ty] = place(0, 0);
  if (zoom) {
    const s = H / 980;
    g.style.transform = `translate(${W / 2 - (width / 2) * s}px, ${-20 * s}px) scale(${s})`;
    root.classList.add('zooming');
    g.getBoundingClientRect(); // start from the whole body
    root.classList.remove('zooming');
  }
  g.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;

  // Labels go down both edges, pointing at the nearest copy of the muscle.
  const order = shown.map((m) => ({ ...m, x: single && flip ? mirror(m.at.x) : m.at.x, y0: m.at.y }));
  order.sort((a, b) => (single ? a.x - b.x : a.y0 - b.y0));
  const left = order.filter((_, i) => (single ? i < Math.ceil(order.length / 2) : i % 2 === 0));
  const right = order.filter((m) => !left.includes(m));
  for (const [labels, onRight] of [[left, false], [right, true]]) {
    for (const l of labels) [l.x, l.y] = place(onRight && !single ? mirror(l.x) : l.x, l.y0);
    spread(labels, H);
    for (const l of labels) {
      const button = document.createElement('button');
      button.className = `tag${onRight ? ' right' : ''}`;
      button.dataset.tag = l.id;
      button.style.top = `${l.top}px`;
      button.innerHTML = `<b>${l.name}</b><small>${l.note}</small>`;
      root.append(button);
      const edge = onRight ? W - button.offsetWidth : button.offsetWidth;
      svg.querySelector('.lines').insertAdjacentHTML('beforeend',
        `<g data-line="${l.id}"><path d="M${edge} ${l.top}L${l.x} ${l.y}"/><circle cx="${l.x}" cy="${l.y}" r="3.5"/></g>`);
    }
  }

  svg.addEventListener('click', (ev) => { const h = hit(ev); if (h) onPick(h.id); });
  root.querySelectorAll('.tag').forEach((b) => b.addEventListener('click', () => onPick(b.dataset.tag)));

  return (id) => {
    root.classList.toggle('picked', !!id);
    root.querySelectorAll('[data-m]').forEach((el) => el.classList.toggle('on', el.dataset.m === id));
    root.querySelectorAll('[data-line]').forEach((el) => el.classList.toggle('on', el.dataset.line === id));
    root.querySelectorAll('.tag').forEach((el) => el.setAttribute('aria-pressed', el.dataset.tag === id));
  };
}
