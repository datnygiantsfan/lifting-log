import { DAYS, freshPlan } from './plan.js';
import {
  load, save, clean, cleanExercise, rowsFor, editRows, doneCount, isDone, begin, nextUp, finish, finishStale,
  lastTime, weekStart, doneThisWeek, suggestion, num, reps, newId, LIMITS,
} from './store.js';
import { MUSCLES, musclesOf, guessMuscles, weekByMuscle } from './muscles.js';
import { PARTS, drawBody, drawPart, sideOf, level } from './bodymap.js';
import { unlockSound, chime, keepAwake, clock } from './timer.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const span = ([a, b], f = String) => (a === b ? f(a) : `${f(a)}–${f(b)}`);

let state = load();
let view = 'workout';
// Where you are on the My plan tab.
let planning = false; // showing the plan editor instead of the body
let part = null; // body part zoomed in on, or null for the whole body
let side = 'front';
let flip = false; // true when the limb on the right of the screen was tapped
let muscle = null; // muscle picked within the part
let showMuscle = null; // refreshes the highlight and details for the picked muscle
let day = todayKey() ?? 'mon';
let rest = null; // { name, from, to, chimed }

function todayKey() {
  return [null, 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
}

function persist() {
  if (!save(state)) toast('Your phone is out of space, so this change was not saved.');
}

/* ---------- Drawing ---------- */

function setRow(e, row, i, last, now) {
  const w = row.done ? row.w : e.sets[i];
  const before = last?.sets[i];
  // After going up in weight, expect the low end of the range, not last time's reps.
  const guess = before && !(w > (before.w ?? 0)) ? before.r : e.reps[0];
  return `<li class="set${row.done ? ' done' : now ? ' now' : ''}" data-i="${i}">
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
  const now = rows.findIndex((r) => !r.done);
  return `<section class="card${all ? ' complete' : ''}" data-id="${esc(e.id)}">
    <header><div><h2>${esc(e.name)}</h2>
      <p>${e.sets.length} × ${span(e.reps)} <b>·</b> rest ${span(e.rest, clock)}</p></div>
    </header>
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}
    ${goUp(e)}
    <ol>${rows.map((r, i) => setRow(e, r, i, last, i === now)).join('')}</ol>
    <footer><button class="quiet" data-act="less" ${e.sets.length < 2 ? 'disabled' : ''}>Remove set</button>
      <button class="quiet" data-act="more" ${e.sets.length >= LIMITS.sets ? 'disabled' : ''}>Add set</button></footer>
  </section>`;
}

/** ", 55 lb", or the weight of each set when they differ. */
function weightText(e) {
  const w = e.sets.every((x) => x === e.sets[0]) ? e.sets[0] : null;
  if (w) return `, ${e.bw ? '+' : ''}${w} lb`;
  if (e.sets.some(Boolean)) return `, ${e.sets.map((x) => x ?? '–').join('/')} lb`;
  return e.bw ? ', body weight' : '';
}

const dayTabs = () => {
  const today = todayKey();
  const done = doneThisWeek(state);
  return `<nav class="days" aria-label="Day">${DAYS.map(([k, short, long]) => `
    <button data-day="${k}" aria-label="${long}${k === today ? ', today' : ''}${done.has(k) ? ', done this week' : ''}" ${k === day ? 'aria-current="true"' : ''}>
      ${short}<s class="${done.has(k) ? 'done' : k === today ? 'today' : ''}">${done.has(k) ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</s></button>`).join('')}</nav>`;
};

const lineText = (e) => `<b>${esc(e.name)}</b><small>${e.sets.length} × ${span(e.reps)}${weightText(e)}</small>`;

function startRow(e) {
  const done = rowsFor(state, day, e).filter((r) => r.done).length;
  const all = done === e.sets.length;
  return `<button class="plan-row" data-id="${esc(e.id)}" data-act="begin" aria-label="Start with ${esc(e.name)}">
    <span class="line">${lineText(e)}
      ${suggestion(state, day, e)?.sets ? '<small class="ready-up">Ready to go up in weight</small>' : ''}</span>
    ${done ? `<span class="count${all ? ' all' : ''}">${all ? 'Done' : `${done} of ${e.sets.length}`}</span>` : ''}
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
}

/** Rough length of a day: 45 seconds of work plus the usual rest for each set. */
const estimate = (ex) => Math.max(5, 5 * Math.round(
  ex.reduce((n, e) => n + e.sets.length * (45 + (e.rest[0] + e.rest[1]) / 2), 0) / 300));

/** The Workout tab before you begin: pick a day and go. */
function drawWorkout() {
  const plan = state.plan[day];
  const total = plan.ex.reduce((n, e) => n + e.sets.length, 0);
  const done = doneCount(state, day);
  const last = state.history.find((h) => h.day === day);
  const week = doneThisWeek(state).size;
  $('#main').innerHTML = `${dayTabs()}
    <div class="hero"><p class="when">${day === todayKey() ? 'Today' : dayName(day, 2)}</p><h1>${esc(plan.title)}</h1>
      <p class="facts"><span id="progress">${done ? `${done} of ${total}` : total} sets</span>
        ${plan.ex.length ? `<span>About ${estimate(plan.ex)} min</span>` : ''}
        ${last ? `<span>Last done ${shortDate(last.start)}</span>` : ''}</p></div>
    ${todayKey() ? '' : `<p class="note rest-day">Sunday is your rest day. You did ${week} of ${DAYS.length} days this week.</p>`}
    ${plan.ex.length ? `<button class="wide primary" data-act="begin">${done ? 'Resume workout' : 'Begin workout'}</button>
      ${done ? '<button class="wide" data-act="finish">Finish workout</button>' : ''}
      <section class="card list">${plan.ex.map(startRow).join('')}</section>`
    : '<p class="empty">No exercises on this day yet.</p>'}
    <button class="quiet edit-plan" data-act="editPlan">Edit this day's plan</button>`;
}

/** The plan editor, on the My plan tab. */
function drawPlan() {
  const { title, ex } = state.plan[day];
  $('#main').innerHTML = `<div class="title"><h1>My plan</h1></div>${muscleTabs()}${dayTabs()}
    <div class="title day-title"><h2>${esc(title)}</h2><p>${plural(ex.reduce((n, e) => n + e.sets.length, 0), 'set')}</p></div>
    ${ex.length ? `<section class="card list">${ex.map((e) => `<div class="plan-row" data-id="${esc(e.id)}">
      <span class="line">${lineText(e)}<small>Rest ${span(e.rest, clock)}</small></span>
      <button class="quiet" data-act="edit" aria-label="Edit ${esc(e.name)}">Edit</button></div>`).join('')}</section>`
    : '<p class="empty">No exercises on this day yet.</p>'}
    <button class="wide" data-act="add">Add exercise</button>
    <button class="quiet edit-plan" data-act="reset">Reset to the original plan</button>`;
}

const muscleTabs = () => `<div class="flip wide-flip" role="group" aria-label="Show">
  <button data-show="body" aria-pressed="${!planning}">Body map</button>
  <button data-show="plan" aria-pressed="${planning}">By day</button></div>`;

/* ---------- Workout mode: one exercise per page, swiped sideways ---------- */

let page = 0; // position in the pager; the page after the last exercise is the finish page
let settle; // timer for hiding the other pages from screen readers
let advance; // timer for moving on once an exercise is complete

function drawActive() {
  const { ex } = state.plan[day];
  const at = ex.findIndex((e) => e.id === state.active.id);
  page = state.active.id === 'end' ? ex.length : at >= 0 ? at : Math.min(page, ex.length);
  $('#main').innerHTML = `<div class="active">
    <header><button class="quiet" data-act="exit">Exit</button><p><span id="where"></span><small id="elapsed"></small></p>
      <button class="quiet" data-act="toEnd">Finish</button></header>
    <nav class="bars" aria-label="Exercises">${ex.map((e) => `<button data-jump="${esc(e.id)}" aria-label="${esc(e.name)}"><i></i></button>`).join('')}</nav>
    <div class="pager">${ex.map((e, i) => `<div class="page">${card(e)}
        <div class="row">${i ? '<button class="quiet" data-act="prev">Previous</button>' : '<span></span>'}
        <button class="quiet" data-act="next">${i < ex.length - 1 ? `Next: ${esc(ex[i + 1].name)}` : 'Finish'}</button></div></div>`).join('')}
      <div class="page" id="end"></div></div></div>`;
  const pager = $('.pager');
  pager.scrollLeft = page * pager.clientWidth;
  pager.addEventListener('scroll', () => {
    const now = Math.min(ex.length, Math.max(0, Math.round(pager.scrollLeft / pager.clientWidth)));
    if (now === page) return;
    page = now;
    showPage();
  }, { passive: true });
  showPage();
}

const elapsed = () => Math.max(0, Math.floor((Date.now() - state.drafts[day].start) / 60000));

/** Brings the header, bars and finish page up to date, and remembers where you are. */
function showPage() {
  const { ex, title } = state.plan[day];
  state.active.id = ex[page]?.id ?? 'end';
  persist();
  $('#where').textContent = page < ex.length ? `Exercise ${page + 1} of ${ex.length}` : 'Finish up';
  document.querySelectorAll('.bars button').forEach((b, i) => {
    const rows = rowsFor(state, day, ex[i]);
    $('i', b).style.setProperty('--done', rows.filter((r) => r.done).length / rows.length);
    if (i === page) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  const current = document.querySelectorAll('.page')[page];
  if (current) current.inert = false;
  // Wait for the swipe to settle: changing the page under a finger can cut the swipe short.
  clearTimeout(settle);
  settle = setTimeout(() => document.querySelectorAll('.page').forEach((p, i) => { p.inert = i !== page; }), 200);
  const left = ex.filter((e) => !isDone(state, day, e));
  const done = doneCount(state, day);
  const reps = ex.reduce((n, e) => n + rowsFor(state, day, e).reduce((r, x) => r + (x.done ? x.r ?? 0 : 0), 0), 0);
  $('#end').innerHTML = `<div class="end"><p class="when">${esc(title)}</p>
    <h2>${left.length ? `${plural(left.length, 'exercise')} left` : 'All sets done'}</h2></div>
    <div class="stats"><p><b>${done}</b>sets</p><p><b>${reps}</b>reps</p><p><b id="total-time">${elapsed()}</b>min</p></div>
    ${left.length ? `<section class="card list">${left.map((e) => {
      const n = rowsFor(state, day, e).filter((r) => !r.done).length;
      return `<button class="muscle" data-jump="${esc(e.id)}"><span><b>${esc(e.name)}</b></span><span class="sets">${plural(n, 'set')} left</span></button>`;
    }).join('')}</section>` : ''}
    ${done ? '<button class="wide primary" data-act="finish">Finish workout</button>' : ''}`;
}

function goToPage(to) {
  const pager = $('.pager');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  pager?.scrollTo({ left: to * pager.clientWidth, behavior: calm ? 'auto' : 'smooth' });
}

const pageOf = (id) => {
  const at = state.plan[day].ex.findIndex((e) => e.id === id);
  return at < 0 ? state.plan[day].ex.length : at;
};

function redrawCard(e) {
  $(`.card[data-id="${CSS.escape(e.id)}"]`).outerHTML = card(e);
  showPage();
}

const shortDate = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const minutes = (h) => Math.round((h.end - h.start) / 60000);

/** "This week", "Last week", or the month. */
function period(t) {
  const weeks = Math.round((weekStart() - weekStart(t)) / (7 * 24 * 3600 * 1000));
  if (weeks <= 0) return 'This week';
  if (weeks === 1) return 'Last week';
  return new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function pastWorkout(h) {
  const sets = h.ex.reduce((n, e) => n + e.sets.length, 0);
  return `<details class="card past" data-h="${esc(h.id)}">
    <summary><span class="line"><b>${esc(h.title)}</b>
      <small>${shortDate(h.start)}${minutes(h) ? ` · ${minutes(h)} min` : ''} · ${plural(sets, 'set')}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></summary>
    <dl>${h.ex.map((e) => `<div><dt>${esc(e.name)}</dt><dd>${esc(e.sets.map((s) => setText(s, e.bw)).join(', '))}</dd></div>`).join('')}</dl>
    <footer><span></span><button class="quiet danger" data-act="forget">Delete workout</button></footer></details>`;
}

function drawHistory() {
  const groups = new Map();
  for (const h of state.history) {
    const name = period(h.start);
    groups.set(name, [...(groups.get(name) ?? []), h]);
  }
  $('#main').innerHTML = `
    <div class="title"><h1>History</h1><p>${state.history.length ? plural(state.history.length, 'workout') : ''}</p></div>
    ${[...groups].map(([name, list]) => `<h2 class="group">${name}</h2>${list.map(pastWorkout).join('')}`).join('')
      || '<div class="card empty"><b>Nothing here yet</b><p>Tap Begin workout and tick off some sets. Finished workouts show up here.</p></div>'}
    <h2 class="group">Backup</h2>
    <section class="card backup">
      <p class="note">Your plan and log are stored only on this phone. Deleting the app deletes them, so save a copy to Files or iCloud now and then.</p>
      <div class="pair"><button class="wide" data-act="export">Save a backup</button>
      <button class="wide" data-act="import">Restore a backup</button></div></section>`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const dayName = (key, at) => DAYS.find(([k]) => k === key)[at];

function drawMuscles() {
  if (planning) drawPlan(); else if (part) drawBodyPart(); else drawWholeBody();
}

/** Sets a week that target any muscle in a body part, counting each exercise once. */
function partSets(name, week) {
  const lifts = new Set(week.filter((m) => m.part === name).flatMap((m) => m.main.map((x) => x.e)));
  return [...lifts].reduce((n, e) => n + e.sets.length, 0);
}

const levelsOf = (week) => Object.fromEntries(week.map((m) => [m.id, level(m)]));

function drawWholeBody() {
  const week = weekByMuscle(state.plan);
  const unknown = DAYS.flatMap(([k]) => state.plan[k].ex.map((e) => ({ day: k, e })))
    .filter(({ e }) => !musclesOf(e).main.length && !musclesOf(e).help.length);
  $('#main').innerHTML = `<div class="title"><h1>My plan</h1></div>${muscleTabs()}
    <p class="hint">Tap a body part to zoom in</p>
    <div id="map" class="whole"></div>
    <div class="sides"><span>Front</span><span>Back</span></div>
    <p class="legend">Sets a week <span><i class="l1"></i>1–5</span><span><i class="l2"></i>6–11</span><span><i class="l3"></i>12+</span></p>
    <div class="parts">${Object.keys(PARTS).map((p) => `<button data-part="${p}"><b>${p}</b><small>${plural(partSets(p, week), 'set')}</small></button>`).join('')}</div>
    ${unknown.length ? `<h2 class="group">Not matched to a muscle</h2><section class="card list">
      ${unknown.map(({ day: k, e }) => `<div class="lift"><span><b>${esc(e.name)}</b><small>${dayName(k, 2)}</small></span>
        <button class="quiet" data-act="assign" data-on="${k}" data-ex="${esc(e.id)}">Set muscles</button></div>`).join('')}</section>` : ''}
    <p class="credit">Muscle map: <a href="https://humanome.co/muscle-map">Humanome</a>, from Z-Anatomy and BodyParts3D, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>`;
  drawBody($('#map'), levelsOf(week), openPart);
}

function openPart(name, from, mirrored = false) {
  part = name;
  side = PARTS[name].sides.includes(from) ? from : PARTS[name].sides[0];
  flip = mirrored;
  muscle = null;
  drawBodyPart(true);
  scrollTo(0, 0);
}

function drawBodyPart(zoom = false) {
  const week = weekByMuscle(state.plan);
  const muscles = week.filter((m) => m.part === part);
  const { sides } = PARTS[part];
  $('#main').innerHTML = `
    <button class="back" data-act="wholeBody"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Whole body</button>
    <div class="title"><h1>${part}</h1>${sides.length > 1 ? `<div class="flip" role="group" aria-label="Side">
      ${sides.map((s) => `<button data-side="${s}" aria-pressed="${s === side}">${s === 'front' ? 'Front' : 'Back'}</button>`).join('')}</div>`
    : `<p>${plural(partSets(part, week), 'set')} a week</p>`}</div>
    <div id="map"></div><div id="below"></div>`;
  const highlight = drawPart($('#map'), {
    part, side, flip, zoom, levels: levelsOf(week), onPick: pick,
    muscles: muscles.map((m) => ({ id: m.id, name: m.name, note: m.total ? plural(m.total, 'set') : m.help.length ? 'Helps' : 'No sets' })),
  });
  showMuscle = () => {
    highlight(muscle);
    const open = muscles.find((m) => m.id === muscle);
    $('#below').innerHTML = open ? muscleDetail(open) : `<section class="card list">${muscles.map(muscleRow).join('')}</section>`;
  };
  showMuscle();
}

function pick(id) {
  // Tapping the same muscle again goes back to the list.
  muscle = muscle === id ? null : id;
  const best = muscle ? sideOf(muscle, side) : side;
  if (best !== side) { side = best; drawBodyPart(); } else showMuscle();
}

function muscleRow(m) {
  const days = DAYS.filter(([k]) => m.days[k]).map(([k, short]) => `${short} ${m.days[k]}`).join(' · ');
  return `<button class="muscle" data-muscle="${m.id}">
    <span><b>${m.name}</b><small>${days || (m.help.length ? 'Only helps on other lifts' : 'Not in your plan')}</small></span>
    <span class="sets">${m.total ? plural(m.total, 'set') : ''}</span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
}

function muscleDetail(m) {
  const on = DAYS.filter(([k]) => m.days[k]);
  const most = Math.max(...Object.values(m.days), 1);
  const week = [...DAYS, ['sun', 'Sun', 'Sunday']];
  const total = (i) => m.main.reduce((n, { e }) => n + e.sets.length * e.reps[i], 0);
  const lift = ({ day: k, e }) => {
    const last = lastTime(state, e.id);
    const when = last && new Date(last.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<div class="lift"><span><b>${esc(e.name)}</b><small>${plural(e.sets.length, 'set')} of ${span(e.reps)} reps${weightText(e)}</small>
      ${last ? `<small>Last done ${when}: ${esc(last.sets.map((s) => setText(s, e.bw)).join(', '))}</small>` : ''}</span>
      <button class="quiet" data-act="edit" data-on="${k}" data-id="${esc(e.id)}" aria-label="Edit ${esc(e.name)}">Edit</button></div>`;
  };
  return `<div class="muscle-head"><h2>${m.name}</h2>
      ${m.total ? `<p>${plural(m.total, 'set')}, ${span([total(0), total(1)])} reps a week</p>` : ''}</div>
    ${m.total ? `<section class="card"><h3>${on.length === 1 ? `All on ${on[0][2]}` : `Sets spread over ${on.length} days`}</h3>
      <ol class="week">${week.map(([k, short, long]) => `<li aria-label="${long}: ${plural(m.days[k] ?? 0, 'set')}">
        <span class="col">${m.days[k] ? `<em>${m.days[k]}</em><i style="height:${Math.round((m.days[k] / most) * 64)}px"></i>` : '<i class="none"></i>'}</span>${short}</li>`).join('')}</ol></section>
      ${on.map(([k, , long]) => `<section class="card list"><header><div><h2>${long}</h2><p>${plural(m.days[k], 'set')}</p></div>
        <button class="quiet" data-act="openDay" data-on="${k}" aria-label="Open ${long}'s workout">Open workout</button></header>
        ${m.main.filter((x) => x.day === k).map(lift).join('')}</section>`).join('')}`
    : `<p class="note">Nothing in your plan targets this muscle directly.${m.help.length ? ' These lifts work it a little.' : ''}</p>`}
    ${m.help.length ? `<h2 class="group">Also helps on</h2><section class="card list">
      ${m.help.map(({ day: k, e }) => `<div class="lift"><span><b>${esc(e.name)}</b><small>${dayName(k, 2)}</small></span>
        <span class="sets">${plural(e.sets.length, 'set')}</span></div>`).join('')}</section>
      ${m.total ? "<p class=\"note\">These aren't counted in the weekly total.</p>" : ''}` : ''}`;
}

let shownScreen = '';
function draw() {
  const working = view === 'workout' && !!state.active;
  document.body.classList.toggle('working', working);
  if (working) day = state.active.day;
  const screen = [view, working, day, planning, part].join();
  if (screen !== shownScreen) {
    shownScreen = screen;
    const main = $('#main');
    main.classList.remove('enter');
    main.getBoundingClientRect(); // restart the fade
    main.classList.add('enter');
  }
  ({ workout: working ? drawActive : drawWorkout, muscles: drawMuscles, history: drawHistory })[view]();
  document.querySelectorAll('.tabs button').forEach((b) => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

/* ---------- Messages with undo ---------- */

let toastTimer;
function toast(message, undo, label = 'Undo') {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? `<button>${label}</button>` : ''}`;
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

function startRest(e, next) {
  if (!e.rest[1]) return;
  const now = Date.now();
  rest = { start: now, label: next ? `Rest, then ${next.name}` : `Rest: ${e.name}`, from: now + e.rest[0] * 1000, to: now + e.rest[1] * 1000, chimed: false };
  keepAwake(true);
  tick();
}

function stopRest() {
  rest = null;
  keepAwake(false);
  tick();
}

function tick() {
  if (state.active && $('#elapsed')) {
    $('#elapsed').textContent = $('#total-time').textContent = elapsed();
    $('#elapsed').textContent += ' min';
  }
  const bar = $('#rest');
  bar.hidden = !rest;
  document.body.classList.toggle('resting', !!rest);
  if (!rest) return;
  const now = Date.now();
  const left = Math.ceil((rest.from - now) / 1000);
  const extra = Math.ceil((rest.to - now) / 1000);
  bar.classList.toggle('ready', left <= 0);
  const whole = left > 0 ? rest.from - rest.start : rest.to - rest.from;
  bar.style.setProperty('--left', Math.min(1, Math.max(0, ((left > 0 ? rest.from : rest.to) - now) / (whole || 1))));
  $('#rest-time').textContent = clock(Math.max(0, left > 0 ? left : extra));
  $('#rest-label').textContent = left > 0 ? rest.label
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
let picks = null; // { muscle id: 'main' | 'help' } shown in the sheet
let picked = false; // true once muscles were chosen by hand

function showPicks({ main, help }) {
  picks = Object.fromEntries([...help.map((id) => [id, 'help']), ...main.map((id) => [id, 'main'])]);
  drawPicks();
}

function drawPicks() {
  $('#picks').innerHTML = MUSCLES.map(([id, name]) => `<button type="button" data-pick="${id}" class="${picks[id] ?? ''}"
    aria-label="${name}: ${{ main: 'main', help: 'helps' }[picks[id]] ?? 'not worked'}">${name}</button>`).join('');
  const names = (kind) => MUSCLES.filter(([id]) => picks[id] === kind).map(([, name]) => name).join(', ');
  $('#picks-summary').textContent = names('main') || names('help') || 'None set';
}

$('#picks').addEventListener('click', (ev) => {
  const id = ev.target.closest('[data-pick]')?.dataset.pick;
  if (!id) return;
  const next = { undefined: 'main', main: 'help' }[picks[id]];
  if (next) picks[id] = next; else delete picks[id];
  picked = true;
  drawPicks();
  $(`[data-pick="${id}"]`).focus();
});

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
  picked = !!v.muscles;
  showPicks(musclesOf(v));
  $('#muscle-box').open = false;
  $('#sheet-more').hidden = !e;
  if (e) {
    const at = state.plan[day].ex.indexOf(e);
    $('[data-sheet="up"]').disabled = at === 0;
    $('[data-sheet="down"]').disabled = at === state.plan[day].ex.length - 1;
  }
  sheet.showModal();
}

sheet.querySelector('form').name.addEventListener('input', (ev) => {
  if (!picked) showPicks(guessMuscles(ev.target.value));
});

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
    muscles: picked ? {
      main: Object.keys(picks).filter((id) => picks[id] === 'main'),
      help: Object.keys(picks).filter((id) => picks[id] === 'help'),
    } : undefined,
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

const exerciseAt = (el) => state.plan[day].ex.find((e) => e.id === el.closest('[data-id]')?.dataset.id);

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
    }
    persist();
    redrawCard(e);
    if (row.done) $(`.card[data-id="${CSS.escape(e.id)}"] .set[data-i="${i}"]`).classList.add('just');
    clearTimeout(advance);
    if (!row.done) return;
    const complete = isDone(state, day, e);
    const next = complete ? nextUp(state, day, e.id) : null;
    if (complete && !next) stopRest(); else startRest(e, next);
    if (!complete) return;
    // Leave a moment to see the last tick, and stay put if you've swiped away meanwhile.
    advance = setTimeout(() => {
      if (state.active?.id === e.id) goToPage(pageOf(next?.id));
    }, 700);
  },
  begin(btn) {
    begin(state, day, btn.closest('.plan-row')?.dataset.id);
    persist();
    draw();
  },
  exit() {
    clearTimeout(advance);
    delete state.active;
    if (!doneCount(state, day)) delete state.drafts[day];
    persist();
    draw();
    scrollTo(0, 0);
  },
  toEnd() { goToPage(pageOf(null)); },
  prev() { goToPage(page - 1); },
  next() { goToPage(page + 1); },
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
  edit(btn, e) {
    if (btn.dataset.on) {
      day = btn.dataset.on;
      e = exerciseAt(btn);
    }
    openSheet(e);
  },
  editPlan() { view = 'muscles'; planning = true; draw(); scrollTo(0, 0); },
  add() { openSheet(null); },
  wholeBody() { part = null; muscle = null; draw(); scrollTo(0, 0); },
  openDay(btn) { day = btn.dataset.on; view = 'workout'; draw(); scrollTo(0, 0); },
  assign(btn) {
    day = btn.dataset.on;
    openSheet(state.plan[day].ex.find((e) => e.id === btn.dataset.ex));
    $('#muscle-box').open = true;
  },
  finish() {
    clearTimeout(advance);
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
  } else if (btn.dataset.muscle) {
    pick(btn.dataset.muscle);
    scrollTo(0, 0);
  } else if (btn.dataset.show) {
    planning = btn.dataset.show === 'plan';
    draw();
  } else if (btn.dataset.jump) {
    goToPage(pageOf(btn.dataset.jump));
  } else if (btn.dataset.part) {
    openPart(btn.dataset.part);
  } else if (btn.dataset.side) {
    side = btn.dataset.side;
    if (muscle && sideOf(muscle, side) !== side) muscle = null;
    drawBodyPart();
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
  planning = false;
  part = null;
  muscle = null;
  draw();
  scrollTo(0, 0);
});

addEventListener('resize', () => {
  if (view === 'muscles' && part) drawBodyPart();
  const pager = $('.pager');
  if (pager) pager.scrollLeft = page * pager.clientWidth;
});

/* ---------- Start ---------- */

if (finishStale(state).length) persist();
draw();

const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('#install').hidden = !!installed;
if (installed) navigator.storage?.persist?.();
if ('serviceWorker' in navigator) watchForUpdates();

async function watchForUpdates() {
  const registration = await navigator.serviceWorker.register('sw.js');
  const offer = () => {
    if (!registration.waiting || !navigator.serviceWorker.controller) return;
    toast('A new version is ready.', () => {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      registration.waiting?.postMessage('update');
    }, 'Update');
  };
  offer();
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', offer);
  });
}
