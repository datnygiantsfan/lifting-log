import { DAYS, freshPlan } from './plan.js';
import {
  load, save, clean, cleanExercise, rowsFor, editRows, doneCount, finish, finishStale,
  lastTime, suggestion, num, reps, newId, LIMITS,
} from './store.js';
import { unlockSound, chime, keepAwake, clock } from './timer.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const span = ([a, b], f = String) => (a === b ? f(a) : `${f(a)}–${f(b)}`);

let state = load();
let view = 'workout';
let day = todayKey() ?? 'mon';
let rest = null; // { name, from, to, chimed }

function todayKey() {
  return [null, 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
}

function persist() {
  if (!save(state)) toast('Your phone is out of space, so this change was not saved.');
}

/* ---------- Drawing ---------- */

function setRow(e, row, i, last) {
  const w = row.done ? row.w : e.sets[i];
  const before = last?.sets[i];
  // After going up in weight, expect the low end of the range, not last time's reps.
  const guess = before && !(w > (before.w ?? 0)) ? before.r : e.reps[0];
  return `<li class="set${row.done ? ' done' : ''}" data-i="${i}">
    <span class="n">${i + 1}</span>
    <label><input data-f="w" inputmode="decimal" autocomplete="off" value="${w ?? ''}"
      placeholder="${e.bw ? 'BW' : '–'}" aria-label="Set ${i + 1} weight in pounds"><i>${e.bw ? '+lb' : 'lb'}</i></label>
    <label><input data-f="r" inputmode="numeric" autocomplete="off" value="${row.r ?? ''}"
      placeholder="${guess}" aria-label="Set ${i + 1} reps"><i>reps</i></label>
    <button class="tick" data-act="tick" aria-pressed="${row.done}" aria-label="Set ${i + 1} done">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
    ${before ? `<p class="last">Last time ${esc(setText(before, e.bw))}</p>` : ''}
  </li>`;
}

const setText = (s, bw) => (s.w === null ? `${s.r}` : `${bw ? '+' : ''}${s.w}×${s.r}`);

function goUp(e) {
  const up = suggestion(state, day, e);
  if (!up) return '';
  const hit = `You hit ${up.reps} reps on every set last time.`;
  if (!up.sets) return `<div class="up"><p>${hit} Add a little weight, or raise your rep goal.</p></div>`;
  const label = up.sets.every((w) => w === up.sets[0]) ? `${up.sets[0]} lb` : up.sets.join(', ');
  return `<div class="up"><p>${hit} Time to go up.</p><button data-act="up">Use ${label}</button></div>`;
}

function card(e) {
  const rows = rowsFor(state, day, e);
  const last = lastTime(state, e.id);
  const all = rows.every((r) => r.done);
  return `<section class="card${all ? ' complete' : ''}" data-id="${esc(e.id)}">
    <header><div><h2>${esc(e.name)}</h2>
      <p>${e.sets.length} × ${span(e.reps)} <b>·</b> rest ${span(e.rest, clock)}</p></div>
      <button class="quiet" data-act="edit" aria-label="Edit ${esc(e.name)}">Edit</button></header>
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}
    ${goUp(e)}
    <ol>${rows.map((r, i) => setRow(e, r, i, last)).join('')}</ol>
    <footer><button class="quiet" data-act="less" ${e.sets.length < 2 ? 'disabled' : ''}>Remove set</button>
      <button class="quiet" data-act="more" ${e.sets.length >= LIMITS.sets ? 'disabled' : ''}>Add set</button></footer>
  </section>`;
}

function drawWorkout() {
  const plan = state.plan[day];
  const today = todayKey();
  $('#main').innerHTML = `
    <nav class="days" aria-label="Day">${DAYS.map(([k, short, long]) => `
      <button data-day="${k}" aria-label="${long}${k === today ? ', today' : ''}" ${k === day ? 'aria-current="true"' : ''}>
        ${short}${k === today ? '<s></s>' : ''}</button>`).join('')}</nav>
    <div class="title"><h1>${esc(plan.title)}</h1><p id="progress"></p></div>
    ${today ? '' : '<p class="note rest-day">Sunday is your rest day.</p>'}
    ${plan.ex.map(card).join('') || '<p class="empty">No exercises on this day yet.</p>'}
    <button class="wide" data-act="add">Add exercise</button>
    <button class="wide primary" data-act="finish" id="finish">Finish workout</button>`;
  drawProgress();
}

function drawProgress() {
  const total = state.plan[day].ex.reduce((n, e) => n + e.sets.length, 0);
  const done = doneCount(state, day);
  $('#progress').textContent = `${done} of ${total} sets`;
  $('#finish').hidden = done === 0;
}

function redrawCard(e) {
  $(`.card[data-id="${CSS.escape(e.id)}"]`).outerHTML = card(e);
  drawProgress();
}

function drawHistory() {
  const day1 = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  $('#main').innerHTML = `
    <div class="title"><h1>History</h1><p>${state.history.length || 'No'} workout${state.history.length === 1 ? '' : 's'}</p></div>
    ${state.history.map((h) => `<section class="card past" data-h="${esc(h.id)}">
      <header><div><h2>${esc(h.title)}</h2><p>${day1(h.start)}${h.end - h.start > 60000 ? ` <b>·</b> ${Math.round((h.end - h.start) / 60000)} min` : ''}</p></div>
        <button class="quiet" data-act="forget" aria-label="Delete this workout">Delete</button></header>
      <dl>${h.ex.map((e) => `<div><dt>${esc(e.name)}</dt><dd>${esc(e.sets.map((s) => setText(s, e.bw)).join(', '))}</dd></div>`).join('')}</dl>
    </section>`).join('') || '<p class="empty">Tick off some sets, then tap Finish workout. It will show up here.</p>'}
    <section class="card backup"><header><div><h2>Backup</h2></div></header>
      <p class="note">Your plan and log are stored only on this phone. Deleting the app deletes them, so save a copy to Files or iCloud now and then.</p>
      <footer><button class="quiet" data-act="export">Save a backup</button>
      <button class="quiet" data-act="import">Restore a backup</button></footer>
      <footer><button class="quiet" data-act="reset">Reset to the original plan</button></footer></section>`;
}

function draw() {
  (view === 'workout' ? drawWorkout : drawHistory)();
  document.querySelectorAll('.tabs button').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

/* ---------- Messages with undo ---------- */

let toastTimer;
function toast(message, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button>Undo</button>' : ''}`;
  el.hidden = false;
  if (undo) $('button', el).onclick = () => { el.hidden = true; undo(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 8000 : 4000);
}

/** Runs a change that removes something, and offers to put it back. */
function undoable(message, change) {
  const before = structuredClone(state);
  change();
  persist();
  draw();
  toast(message, () => { state = before; persist(); draw(); });
}

/* ---------- Rest timer ---------- */

function startRest(e) {
  if (!e.rest[1]) return;
  const now = Date.now();
  rest = { name: e.name, from: now + e.rest[0] * 1000, to: now + e.rest[1] * 1000, chimed: false };
  keepAwake(true);
  tick();
}

function stopRest() {
  rest = null;
  keepAwake(false);
  tick();
}

function tick() {
  const bar = $('#rest');
  bar.hidden = !rest;
  document.body.classList.toggle('resting', !!rest);
  if (!rest) return;
  const now = Date.now();
  const left = Math.ceil((rest.from - now) / 1000);
  const extra = Math.ceil((rest.to - now) / 1000);
  bar.classList.toggle('ready', left <= 0);
  $('#rest-time').textContent = clock(Math.max(0, left > 0 ? left : extra));
  $('#rest-label').textContent = left > 0 ? `Rest: ${rest.name}`
    : extra > 0 ? 'Go when ready' : 'Rest is over';
  if (left <= 0 && !rest.chimed) { rest.chimed = true; chime(); }
  if (extra < -30) stopRest();
}
setInterval(tick, 250);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (rest) keepAwake(true);
  if (finishStale(state).length) { persist(); draw(); }
  tick();
});

$('#rest').addEventListener('click', (ev) => {
  const act = ev.target.closest('button')?.dataset.rest;
  if (act === 'skip') return stopRest();
  if (!act || !rest) return;
  // Adding time once rest is already up starts from now, not from the past.
  const shift = Number(act) * 1000;
  const base = Math.max(rest.from, shift > 0 ? Date.now() : 0);
  const gap = rest.to - rest.from;
  rest.from = base + shift;
  rest.to = rest.from + gap;
  if (rest.from > Date.now()) rest.chimed = false;
  tick();
});

/* ---------- Edit sheet ---------- */

const sheet = $('#sheet');
let editing = null; // exercise id, or null when adding

function openSheet(e) {
  editing = e?.id ?? null;
  const v = e ?? { name: '', sets: [null, null, null], reps: [8, 12], rest: [90, 120], bw: false };
  const mixed = v.sets.some((w) => w !== v.sets[0]);
  const f = sheet.querySelector('form');
  f.reset();
  $('#sheet-title').textContent = e ? 'Edit exercise' : 'Add exercise';
  f.name.value = v.name;
  f.sets.value = v.sets.length;
  f.weight.value = mixed ? '' : v.sets[0] ?? '';
  f.weight.placeholder = mixed ? 'Varies by set' : v.bw ? 'Body weight' : 'Not set';
  f.weight.dataset.was = f.weight.value;
  f.repsLow.value = v.reps[0];
  f.repsHigh.value = v.reps[1];
  for (const [name, val] of [['restLow', v.rest[0]], ['restHigh', v.rest[1]]]) {
    const options = Array.from({ length: 41 }, (_, i) => i * 15);
    if (!options.includes(val)) options.push(val);
    f[name].innerHTML = options.sort((a, b) => a - b).map((s) => `<option value="${s}">${s ? clock(s) : 'None'}</option>`).join('');
    f[name].value = val;
  }
  f.bw.checked = v.bw;
  $('#sheet-more').hidden = !e;
  if (e) {
    const at = state.plan[day].ex.indexOf(e);
    $('[data-sheet="up"]').disabled = at === 0;
    $('[data-sheet="down"]').disabled = at === state.plan[day].ex.length - 1;
  }
  sheet.showModal();
}

sheet.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const exercises = state.plan[day].ex;
  const old = exercises.find((e) => e.id === editing);
  const count = Math.min(LIMITS.sets, Math.max(1, reps(f.sets.value) ?? old?.sets.length ?? 3));
  const kept = old?.sets ?? [];
  // An untouched weight box keeps weights that differ from set to set.
  const sets = Array.from({ length: count }, (_, i) => (old && f.weight.value === f.weight.dataset.was
    ? kept[i] ?? kept.at(-1) : num(f.weight.value, LIMITS.weight)));
  const next = cleanExercise({
    id: old?.id ?? newId(), name: f.name.value, sets, note: old?.note, bw: f.bw.checked,
    reps: [f.repsLow.value, f.repsHigh.value], rest: [f.restLow.value, f.restHigh.value],
  });
  if (old) exercises[exercises.indexOf(old)] = next; else exercises.push(next);
  persist();
  sheet.close();
  draw();
});

sheet.addEventListener('click', (ev) => {
  const act = ev.target.closest('[data-sheet]')?.dataset.sheet;
  if (!act) return;
  sheet.close();
  if (act === 'cancel') return;
  const exercises = state.plan[day].ex;
  const at = exercises.findIndex((e) => e.id === editing);
  if (act === 'delete') {
    undoable(`${exercises[at].name} removed.`, () => exercises.splice(at, 1));
    return;
  }
  const to = act === 'up' ? at - 1 : at + 1;
  [exercises[at], exercises[to]] = [exercises[to], exercises[at]];
  persist();
  draw();
});

/* ---------- Taps and typing ---------- */

const exerciseAt = (el) => state.plan[day].ex.find((e) => e.id === el.closest('.card')?.dataset.id);

$('#main').addEventListener('input', (ev) => {
  const { f } = ev.target.dataset;
  if (!f) return;
  const e = exerciseAt(ev.target);
  const li = ev.target.closest('.set');
  const i = Number(li.dataset.i);
  const rows = editRows(state, day, e);
  if (f === 'r') {
    rows[i].r = reps(ev.target.value);
  } else {
    const was = rows[i].done ? rows[i].w : e.sets[i];
    const now = num(ev.target.value, LIMITS.weight);
    e.sets[i] = now;
    if (rows[i].done) rows[i].w = now;
    // Carry a new weight down to the later sets that matched this one.
    for (let j = i + 1; j < e.sets.length; j++) {
      if (rows[j].done || e.sets[j] !== was) continue;
      e.sets[j] = now;
      li.parentElement.children[j].querySelector('[data-f="w"]').value = now ?? '';
    }
  }
  persist();
});

const actions = {
  tick(btn, e) {
    unlockSound();
    const li = btn.closest('.set');
    const i = Number(li.dataset.i);
    const row = editRows(state, day, e)[i];
    row.done = !row.done;
    if (row.done) {
      row.w = e.sets[i];
      row.r ??= Number($('[data-f="r"]', li).placeholder);
      startRest(e);
    }
    persist();
    redrawCard(e);
  },
  more(_, e) { e.sets.push(e.sets.at(-1)); persist(); redrawCard(e); },
  less(_, e) {
    const wasDone = rowsFor(state, day, e).at(-1).done;
    const remove = () => {
      e.sets.pop();
      if (state.drafts[day]?.rows[e.id]) editRows(state, day, e);
    };
    if (wasDone) { undoable('Set removed.', remove); } else { remove(); persist(); redrawCard(e); }
  },
  up(_, e) {
    const { sets } = suggestion(state, day, e);
    undoable(`${e.name} raised.`, () => { e.sets = sets; });
  },
  edit(_, e) { openSheet(e); },
  add() { openSheet(null); },
  finish() {
    stopRest();
    undoable('Workout saved to History.', () => finish(state, day));
    scrollTo(0, 0);
  },
  forget(btn) {
    const { h } = btn.closest('.card').dataset;
    undoable('Workout deleted.', () => { state.history = state.history.filter((x) => x.id !== h); });
  },
  reset() {
    undoable('Plan reset. Your history is kept.', () => { state.plan = freshPlan(); state.drafts = {}; });
  },
  async export() {
    const stamp = new Date().toLocaleDateString('en-CA');
    const file = new File([JSON.stringify(state, null, 1)], `workout-backup-${stamp}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  import() { $('#file').click(); },
};

$('#main').addEventListener('click', (ev) => {
  const btn = ev.target.closest('button');
  if (!btn) return;
  if (btn.dataset.day) {
    day = btn.dataset.day;
    draw();
    scrollTo(0, 0);
  } else if (btn.dataset.act) {
    actions[btn.dataset.act](btn, exerciseAt(btn));
  }
});

$('#file').addEventListener('change', async (ev) => {
  const [file] = ev.target.files;
  ev.target.value = '';
  if (!file) return;
  let next;
  try { next = clean(JSON.parse(await file.text())); } catch {
    toast("That file isn't a workout backup, so nothing was changed.");
    return;
  }
  undoable('Backup restored.', () => { state = next; });
});

$('.tabs').addEventListener('click', (ev) => {
  const next = ev.target.closest('button')?.dataset.view;
  if (!next) return;
  view = next;
  draw();
  scrollTo(0, 0);
});

/* ---------- Start ---------- */

if (finishStale(state).length) persist();
draw();

const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('#install').hidden = !!installed;
if (installed) navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
