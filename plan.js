// The starting plan. Once the app has run, your edits live on the phone and
// this file is only used again by "Reset to the original plan".
// ex(name, weight per set, [reps low, high], [rest low, high] in seconds, extras)
// A weight of null means body weight (bw) or not filled in yet.
const same = (n, w) => Array(n).fill(w);
const ex = (name, sets, reps, rest, extra = {}) => ({ name, sets, reps, rest, bw: false, note: '', ...extra });
const BW = { bw: true };

export const DAYS = [
  ['mon', 'Mon', 'Monday'], ['tue', 'Tue', 'Tuesday'], ['wed', 'Wed', 'Wednesday'],
  ['thu', 'Thu', 'Thursday'], ['fri', 'Fri', 'Friday'], ['sat', 'Sat', 'Saturday'],
];

const PLAN = {
  mon: { title: 'Back, biceps, abs', ex: [
    ex('Pull-ups', same(3, null), [6, 10], [120, 150], BW),
    ex('Lat pulldowns', same(3, null), [8, 12], [120, 150]),
    ex('Single-arm DB rows', same(3, 55), [8, 12], [120, 150]),
    ex('Low row', same(2, 85), [8, 12], [120, 120]),
    ex('Face pulls', same(3, 40), [12, 20], [90, 120]),
    ex('Barbell curls', same(3, 60), [8, 12], [120, 120]),
    ex('Hammer curls', same(2, 30), [10, 15], [120, 120]),
    ex('Machine crunch', same(3, 50), [12, 20], [120, 120]),
    ex('Captain leg raises', same(2, null), [15, 15], [90, 120], BW),
  ] },
  tue: { title: 'Chest, shoulders', ex: [
    ex('Incline DB bench', same(3, 47.5), [8, 12], [120, 180]),
    ex('Seated DB shoulder press', same(3, 40), [6, 10], [120, 180]),
    ex('Flat DB bench', same(2, 55), [8, 12], [120, 180]),
    ex('Dips', same(2, null), [8, 12], [90, 120], BW),
    ex('Cable lateral raises', same(3, 7.5), [12, 20], [90, 120]),
    ex('Rear delt fly', [70, 80], [12, 20], [90, 120]),
  ] },
  wed: { title: 'Legs, abs', ex: [
    ex('Goblet squat', same(3, 40), [8, 12], [120, 150]),
    ex('DB Romanian deadlift', same(3, 30), [8, 12], [120, 150]),
    ex('Leg press', [180, 180, 270, 270], [8, 12], [120, 180],
      { note: '2 plates a side for two sets, then 3. Sled not counted.' }),
    ex('Seated leg curl', same(3, 115), [10, 15], [120, 120]),
    ex('Calf raises', same(4, 230), [10, 15], [120, 120]),
    ex('Hip abduction', same(2, 190), [12, 15], [90, 90]),
    ex('Hip adduction', same(2, 190), [10, 15], [90, 90]),
    ex('Machine crunch', same(3, 50), [12, 20], [120, 120]),
    ex('Captain leg raises', same(2, null), [15, 15], [90, 120], BW),
  ] },
  thu: { title: 'Shoulders, arms', ex: [
    ex('Seated DB shoulder press', same(3, 40), [6, 10], [120, 180]),
    ex('DB lateral raises', same(4, 17.5), [12, 20], [90, 90]),
    ex('Rear delt fly', same(3, 80), [12, 20], [90, 90]),
    ex('Hammer curls', same(3, 32.5), [8, 12], [120, 120]),
    ex('Cable bicep curls', same(2, 30), [10, 15], [90, 120]),
    ex('Tricep pushdowns', same(3, 34), [10, 15], [90, 120]),
    ex('Overhead tricep extensions', same(3, 30), [10, 15], [90, 120]),
  ] },
  fri: { title: 'Back, abs', ex: [
    ex('Pull-ups', same(3, null), [8, 12], [120, 150], BW),
    ex('Single-arm DB rows', same(3, 55), [8, 12], [120, 150]),
    ex('Low row', same(3, 85), [8, 12], [120, 150]),
    ex('Face pulls', same(3, 35), [12, 20], [90, 120]),
    ex('Machine crunch', same(3, 50), [10, 15], [120, 120]),
    ex("Captain's chair leg raises", same(2, null), [12, 15], [90, 120], BW),
  ] },
  sat: { title: 'Chest, triceps', ex: [
    ex('Incline DB bench', same(3, 47.5), [8, 12], [120, 150]),
    ex('Flat DB bench', same(3, 55), [6, 10], [120, 180]),
    ex('Dips', same(3, null), [8, 12], [90, 120], BW),
    ex('Pec fly', same(2, 85), [12, 15], [90, 120]),
    ex('Cable lateral raises', same(3, 7.5), [12, 20], [90, 120]),
    ex('Overhead tricep extensions', same(3, 30), [10, 15], [90, 120]),
    ex('Single-arm tricep pushdowns', same(3, 20), [10, 15], [90, 90]),
  ] },
};

export function freshPlan() {
  const plan = structuredClone(PLAN);
  for (const [day] of DAYS) plan[day].ex.forEach((e, i) => { e.id = `${day}-${i}`; });
  return plan;
}
