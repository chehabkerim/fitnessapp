// Writes a synthetic gym log (the importer's input shape) for e2e tests and screenshots. Not real data.
// Usage: node scripts/sample-gymlog.mjs [out.json]  (default e2e/fixtures/gym-log-sample.json)
import { writeFileSync } from 'node:fs';

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const round = (v, step) => Math.round(v / step) * step;

// name → [start, end, step]; per session the weight creeps from start to end with a little noise.
const DAYS = {
  'Back & Chest': [['Incline bench dumbbell', 18, 30, 2], ['Chest press', 45, 75, 2.5], ['Lat pulldown', 52, 81.25, 1.25], ['Close grip row', 50, 72.5, 2.5], ['Flat press', 26, 26, 2]],
  Arms: [['Preacher curl', 24, 66.25, 1.25], ['Tricep rope', 20, 37.5, 2.5], ['Hammer curl', 12, 22, 2], ['Skull crushers', 20, 32.5, 2.5], ['Assisted dips', 40, 15, 5]],
  Shoulders: [['Vertical shoulder press', 40, 62.5, 2.5], ['Lateral raises dumbbell', 8, 14, 1], ['Rear delts', 30, 47.5, 2.5], ['Shrugs', 60, 90, 5]],
  Legs: [['Leg extension', 50, 85, 5], ['Hamstring curl', 40, 65, 5], ['Abductor', 50, 80, 5], ['Adductor', 45, 70, 5]],
};
const order = ['Back & Chest', 'Arms', 'Shoulders', 'Legs'];
const sessions = [];
const start = new Date(2026, 0, 5);
let i = 0;
for (let d = new Date(start); d < new Date(2026, 10, 30); d.setDate(d.getDate() + (rand() < 0.7 ? 2 : 1))) {
  const day = order[i % order.length];
  const t = i / 110;
  const exercises = DAYS[day].map(([name, a, b, step]) => {
    // Flat press moves to a new machine in March: 26 → 40 kg (a setup change, not progress).
    const base = name === 'Flat press' ? (d >= new Date(2026, 2, 1) ? 40 + 10 * t : 26) : a + (b - a) * Math.min(1, t);
    const w = round(base * (1 + (rand() - 0.5) * 0.04), step);
    const done = rand() > 0.1;
    return { done, pr: false, raw: `${name} ${w}kg`, variants: [{ name, weight_kg: w, reps: 8 + Math.floor(rand() * 5) }, { name, weight_kg: w, reps: 8 }] };
  });
  exercises.push({ done: true, pr: false, raw: 'Plank', variants: [{ name: 'Plank', weight_kg: null, reps: null }] });
  sessions.push({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, day, note: '', exercises });
  i++;
}
const out = process.argv[2] ?? 'e2e/fixtures/gym-log-sample.json';
writeFileSync(out, JSON.stringify({ units: 'kg', sessions }));
console.log(`${sessions.length} sessions → ${out}`);
