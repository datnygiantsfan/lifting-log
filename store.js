import { DAYS, freshPlan } from './plan.js';
import { cleanMuscles } from './muscles.js';

const KEY = 'lifting-log-v1';
export const LIMITS = { sets: 12, reps: 999, weight: 2000, rest: 900 };

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const text = (v, max) => String(v ?? '').slice(0, max);

/** Reads a typed number ("47,5" or "47.5"). Blank or nonsense gives null. */
export function num(v, max) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 100) / 100) : null;
}
export const reps = (v) => { const n = num(v, LIMITS.reps); return n === null ? null : Math.round(n); };
const weight = (v) => num(v, LIMITS.weight);

function range(v, lo, hi, fallback) {
  const a = num(v?.[0], hi) ?? fallback[0];
  const b = num(v?.[1], hi) ?? a;
  return [clamp(Math.round(Math.min(a, b)), lo, hi), clamp(Math.round(Math.max(a, b)), lo, hi)];
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function cleanExercise(e) {
  const sets = (Array.isArray(e.sets) ? e.sets : [null]).slice(0, LIMITS.sets).map(weight);
  const muscles = cleanMuscles(e.muscles);
  return {
    id: text(e.id, 40) || newId(),
    name: text(e.name, 60).trim() || 'Exercise',
    sets: sets.length ? sets : [null],
    reps: range(e.reps, 1, LIMITS.reps, [8, 12]),
    rest: range(e.rest, 0, LIMITS.rest, [90, 120]),
    bw: !!e.bw,
    note: text(e.note, 200),
    ...(muscles && { muscles }),
  };
}

const list = (v) => (Array.isArray(v) ? v : []);

/** Rebuilds a trustworthy state from saved data or a backup file. Throws if it isn't one. */
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || !raw.plan) throw new Error('Not a workout backup');
  const fallback = freshPlan();
  const out = { v: 1, plan: {}, drafts: {}, history: [] };
  for (const [day] of DAYS) {
    const src = raw.plan[day];
    out.plan[day] = src
      ? { title: text(src.title, 60) || fallback[day].title, ex: list(src.ex).map(cleanExercise) }
      : fallback[day];
    const d = raw.drafts?.[day];
    if (d && Number.isFinite(d.start) && Number.isFinite(d.last)) {
      const rows = {};
      for (const e of out.plan[day].ex) {
        if (Array.isArray(d.rows?.[e.id])) {
          rows[e.id] = d.rows[e.id].slice(0, LIMITS.sets)
            .map((r) => ({ r: reps(r?.r), w: weight(r?.w), done: !!r?.done }));
        }
      }
      out.drafts[day] = { start: d.start, last: d.last, rows };
    }
  }
  // The workout in progress on screen: { day, id: the exercise showing, or 'end' }.
  if (out.drafts[raw.active?.day]) out.active = { day: raw.active.day, id: text(raw.active.id, 40) };
  out.history = list(raw.history).filter((h) => h && Number.isFinite(h.start)).map((h) => ({
    id: text(h.id, 40) || newId(),
    day: DAYS.some(([d]) => d === h.day) ? h.day : 'mon',
    title: text(h.title, 60),
    start: h.start,
    end: Number.isFinite(h.end) ? h.end : h.start,
    ex: list(h.ex).map((e) => ({
      id: text(e?.id, 40), name: text(e?.name, 60), bw: !!e?.bw,
      sets: list(e?.sets).map((s) => ({ w: weight(s?.w), r: reps(s?.r) ?? 0 })),
    })),
  })).sort((a, b) => b.start - a.start);
  return out;
}

export const freshState = () => ({ v: 1, plan: freshPlan(), drafts: {}, history: [] });

export function load() {
  const saved = localStorage.getItem(KEY);
  if (!saved) return freshState();
  try {
    return clean(JSON.parse(saved));
  } catch {
    // Keep the unreadable copy rather than overwriting someone's log with a blank one.
    localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, saved);
    return freshState();
  }
}

/** Returns false when the phone refuses to store the data. */
export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

/** The sets being logged for one exercise, always as long as the plan's set list. */
export function rowsFor(state, day, e) {
  const rows = (state.drafts[day]?.rows[e.id] ?? []).slice(0, e.sets.length);
  while (rows.length < e.sets.length) rows.push({ r: null, w: null, done: false });
  return rows;
}

export function editRows(state, day, e) {
  const now = Date.now();
  const draft = (state.drafts[day] ??= { start: now, last: now, rows: {} });
  draft.last = now;
  return (draft.rows[e.id] = rowsFor(state, day, e));
}

export const doneCount = (state, day) =>
  state.plan[day].ex.reduce((n, e) => n + rowsFor(state, day, e).filter((r) => r.done).length, 0);

/** Moves a day's ticked sets into history. Returns the session, or null if nothing was ticked. */
export function finish(state, day) {
  const draft = state.drafts[day];
  if (!draft) return null;
  const exercises = state.plan[day].ex.map((e) => ({
    id: e.id, name: e.name, bw: e.bw,
    sets: rowsFor(state, day, e).filter((r) => r.done).map((r) => ({ w: r.w, r: r.r ?? 0 })),
  })).filter((e) => e.sets.length);
  delete state.drafts[day];
  if (state.active?.day === day) delete state.active;
  if (!exercises.length) return null;
  const session = { id: newId(), day, title: state.plan[day].title, start: draft.start, end: draft.last, ex: exercises };
  state.history.push(session);
  state.history.sort((a, b) => b.start - a.start);
  return session;
}

/** Midnight at the start of the Monday of the week that holds this time. */
export function weekStart(t = Date.now()) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Days of the plan finished since Monday. */
export function doneThisWeek(state) {
  const from = weekStart();
  return new Set(state.history.filter((h) => h.start >= from).map((h) => h.day));
}

export const isDone = (state, day, e) => rowsFor(state, day, e).every((r) => r.done);

/** Opens workout mode on a day, at one exercise or at the first unfinished one. */
export function begin(state, day, id) {
  const now = Date.now();
  if (!state.drafts[day]) state.drafts[day] = { start: now, last: now, rows: {} };
  else if (!doneCount(state, day)) state.drafts[day].start = state.drafts[day].last = now;
  const { ex } = state.plan[day];
  state.active = { day, id: id ?? ex.find((e) => !isDone(state, day, e))?.id ?? 'end' };
}

/** The next unfinished exercise after this one, looping back for any that were skipped. */
export function nextUp(state, day, id) {
  const { ex } = state.plan[day];
  const at = ex.findIndex((e) => e.id === id);
  return [...ex.slice(at + 1), ...ex.slice(0, at)].find((e) => !isDone(state, day, e)) ?? null;
}

const STALE = 8 * 60 * 60 * 1000;
/** Saves workouts someone walked away from without tapping Finish. Returns the days it closed. */
export function finishStale(state, now = Date.now()) {
  const days = DAYS.map(([d]) => d).filter((d) => state.drafts[d] && now - state.drafts[d].last > STALE);
  days.forEach((d) => finish(state, d));
  return days;
}

export function lastTime(state, id) {
  for (const h of state.history) {
    const e = h.ex.find((x) => x.id === id);
    if (e) return { start: h.start, sets: e.sets };
  }
  return null;
}

/** A sensible jump: about 5%, in 2.5 lb steps, from 2.5 up to 10 lb. */
export const jump = (w) => clamp(Math.round((w * 0.05) / 2.5) * 2.5, 2.5, 10);

/**
 * Whether it's time to go up: every planned set reached the top of the rep range last
 * time, and the weights haven't been changed since. Returns null, or { reps, sets } where
 * sets holds the suggested weights (null for plain body weight work).
 */
export function suggestion(state, day, e) {
  const last = lastTime(state, e.id);
  const top = e.reps[1];
  if (!last || last.sets.length < e.sets.length) return null;
  if (rowsFor(state, day, e).some((r) => r.done)) return null;
  if (!e.sets.every((w, i) => last.sets[i].r >= top && last.sets[i].w === w)) return null;
  if (e.sets.every((w) => w > 0)) return { reps: top, sets: e.sets.map((w) => w + jump(w)) };
  return e.bw && e.sets.every((w) => !w) ? { reps: top, sets: null } : null;
}
