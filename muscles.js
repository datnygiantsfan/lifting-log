// Which muscles each exercise works. "main" muscles get full credit for a set;
// "help" muscles assist and are listed separately, never added to the total.

/** [id, label, body part], in the order the Muscles tab lists them. */
export const MUSCLES = [
  ['upperchest', 'Upper chest', 'Chest'], ['chest', 'Mid and lower chest', 'Chest'],
  ['uppertraps', 'Upper traps', 'Back'], ['upperback', 'Upper back', 'Back'], ['lats', 'Lats', 'Back'], ['lowerback', 'Lower back', 'Back'],
  ['frontdelts', 'Front delts', 'Shoulders'], ['sidedelts', 'Side delts', 'Shoulders'], ['reardelts', 'Rear delts', 'Shoulders'],
  ['biceps', 'Biceps', 'Arms'], ['triceps', 'Triceps', 'Arms'], ['forearms', 'Forearms', 'Arms'],
  ['abs', 'Abs', 'Core'], ['obliques', 'Obliques', 'Core'], ['hipflexors', 'Hip flexors', 'Core'],
  ['quads', 'Quads', 'Legs'], ['hamstrings', 'Hamstrings', 'Legs'], ['glutes', 'Glutes', 'Legs'],
  ['sideglutes', 'Side glutes', 'Legs'], ['innerthighs', 'Inner thighs', 'Legs'], ['calves', 'Calves', 'Legs'],
  ['shins', 'Shins', 'Legs'],
];

// First match wins, so specific names come before general ones.
const RULES = [
  [/rear delt|reverse (fly|pec)/, 'reardelts', 'upperback'],
  [/face pull/, 'reardelts upperback', ''],
  [/shrug/, 'uppertraps', 'forearms'],
  [/lateral raise|side raise|upright row/, 'sidedelts', 'uppertraps'],
  [/front raise/, 'frontdelts', ''],
  [/(shoulder|overhead|military|arnold) press/, 'frontdelts', 'sidedelts triceps'],
  [/tricep|push-?downs?|skull ?crusher|kickback/, 'triceps', ''],
  [/leg curl|hamstring curl/, 'hamstrings', 'calves'],
  [/hammer curl|reverse curl/, 'biceps forearms', ''],
  [/wrist curl/, 'forearms', ''],
  [/leg raise|knee raise/, 'abs', 'hipflexors'],
  [/oblique|russian twist|side bend|side plank|wood ?chop/, 'obliques', 'abs'],
  [/crunch|sit-?up|plank|\babs?\b/, 'abs', ''],
  [/curl/, 'biceps', 'forearms'],
  [/pull-?ups?\b|chin-?ups?\b|pull-?downs?\b/, 'lats', 'biceps upperback forearms'],
  [/deadlift|\brdl\b/, 'hamstrings glutes', 'lowerback uppertraps forearms'],
  [/back extension/, 'lowerback', 'glutes hamstrings'],
  [/\brows?\b/, 'lats upperback', 'biceps reardelts'],
  [/\bdips?\b/, 'chest triceps', 'frontdelts'],
  [/tibialis|toe raise/, 'shins', ''],
  [/calf|calves/, 'calves', ''],
  [/abduct/, 'sideglutes', ''],
  [/adduct/, 'innerthighs', ''],
  [/leg extension/, 'quads', ''],
  [/hip thrust|glute bridge/, 'glutes', 'hamstrings'],
  [/squat|leg press|lunge|step-?up/, 'quads glutes', 'innerthighs'],
  [/fly|flye|pec deck/, 'chest', 'frontdelts'],
  [/incline.*(bench|press)/, 'upperchest chest', 'frontdelts triceps'],
  [/bench|chest press|push-?ups?\b/, 'chest', 'frontdelts triceps'],
];
const split = (s) => s.split(' ').filter(Boolean);

/** Best guess from an exercise's name. Both lists are empty when nothing matches. */
export function guessMuscles(name) {
  const rule = RULES.find(([re]) => re.test(name.toLowerCase()));
  return { main: split(rule?.[1] ?? ''), help: split(rule?.[2] ?? '') };
}

/** Muscles picked by hand if there are any, otherwise the guess. */
export const musclesOf = (e) => e.muscles ?? guessMuscles(e.name);

/** Checks saved picks. Returns undefined when none were made, so the guess applies. */
export function cleanMuscles(v) {
  if (!v || !Array.isArray(v.main) || !Array.isArray(v.help)) return undefined;
  const main = MUSCLES.map(([id]) => id).filter((id) => v.main.includes(id));
  return { main, help: MUSCLES.map(([id]) => id).filter((id) => v.help.includes(id) && !main.includes(id)) };
}

/** Weekly picture of every muscle: { id, name, part, total, days: {mon: 6}, main, help }. */
export function weekByMuscle(plan) {
  const all = MUSCLES.map(([id, name, part]) => ({ id, name, part, total: 0, days: {}, main: [], help: [] }));
  for (const [day, { ex }] of Object.entries(plan)) {
    for (const e of ex) {
      const { main, help } = musclesOf(e);
      for (const m of all) {
        if (main.includes(m.id)) {
          m.main.push({ day, e });
          m.total += e.sets.length;
          m.days[day] = (m.days[day] ?? 0) + e.sets.length;
        } else if (help.includes(m.id)) m.help.push({ day, e });
      }
    }
  }
  return all;
}
