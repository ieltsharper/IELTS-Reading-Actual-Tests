// One-shot guides: turn _generator/strategy/<topic>/<slug>.json into data/<topic>.json `strategy` blocks.
//   node _generator/oneshot-apply.mjs <topic> --check     validate only (answers = key, quotes appear in the passage, every question covered)
//   node _generator/oneshot-apply.mjs <topic>             validate, then write `strategy` into data/<topic>.json
// Source file format (Vietnamese text, English quotes):
// { "step1": "...", "types": [["1-5","Dạng","Locate được?","Từ khóa"], ...], "typesNote": "...",
//   "walk": [ { "para": "Đoạn 1", "idea": "ý chính", "answers": [ { "q": 1, "ans": "TRUE", "quote": "text copied from passage", "how": "..." } ], "note": "..." } ],
//   "tips": ["..."] }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderStrategy } from './study.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const topic = process.argv[2];
const checkOnly = process.argv.includes('--check');
const dataFile = path.join(root, 'data', `${topic}.json`);
const dir = path.join(root, '_generator', 'strategy', topic);
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

const norm = (s) => String(s).replace(/[‘’‛′`]/g, "'").replace(/[“”„]/g, '"').replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
const runsText = (runs) => (runs || []).map((r) => r.t ?? '').join('');
const blockText = (b) => (b.runs ? runsText(b.runs) : Array.isArray(b) ? b.map(blockText).join(' ') : JSON.stringify(b));
let problems = 0;
const bad = (slug, msg) => { problems++; console.log(`  PROBLEM ${slug}: ${msg}`); };

let done = 0;
for (const p of data.passages) {
  const f = path.join(dir, `${p.slug}.json`);
  if (!fs.existsSync(f)) continue;
  let g;
  try { g = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { bad(p.slug, 'invalid JSON: ' + e.message); continue; }
  const body = norm(p.body.map(blockText).join(' '));
  // "Choose TWO/THREE" questions keep their key on the group, not in p.key
  const key = { ...p.key };
  const multis = (p.groups || []).filter((x) => x.type === 'multi' && x.key);
  for (const m of multis) for (const n of m.numbers) key[String(n)] = { answer: m.key.answer, accept: m.key.accept, multi: true };
  const given = {};
  const keyNums = Object.keys(key).map(Number);
  const seen = new Set();
  if (!g.step1 || !Array.isArray(g.types) || !g.types.length || !Array.isArray(g.walk) || !g.walk.length) { bad(p.slug, 'missing step1/types/walk'); continue; }
  for (const w of g.walk) {
    if (!w.para || !w.idea) bad(p.slug, 'walk item without para/idea');
    for (const a of w.answers || []) {
      const k = key[String(a.q)];
      if (!k) { bad(p.slug, `Q${a.q} is not in the key`); continue; }
      seen.add(Number(a.q));
      given[a.q] = norm(a.ans);
      const okAns = (k.multi ? k.accept || [] : [k.answer, ...(k.accept || [])]).flat().map(norm);
      if (!okAns.includes(norm(a.ans))) bad(p.slug, `Q${a.q} answer "${a.ans}" differs from key "${k.answer}"`);
      if (!a.how) bad(p.slug, `Q${a.q} has no explanation`);
      if (a.quote) for (const frag of String(a.quote).split(/\.{3}|…/).map(norm).filter((x) => x.length > 2)) if (!body.includes(frag)) bad(p.slug, `Q${a.q} quote not in passage: "${frag}"`);
    }
  }
  for (const m of multis) { const l = m.numbers.map((n) => given[n]).filter(Boolean); if (new Set(l).size !== l.length) bad(p.slug, `Q${m.label} repeats a letter`); }
  for (const n of keyNums) if (!seen.has(n)) { if (key[n].multi) console.log(`  note ${p.slug}: Q${n} (choose several) has no answer box`); else bad(p.slug, `Q${n} not covered`); }
  if (!checkOnly) p.strategy = renderStrategy(g);
  done++;
}
console.log(`${topic}: ${done} guide file(s) read, ${problems} problem(s)`);
if (!checkOnly && !problems) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 1) + '\n');
}
process.exit(problems ? 1 : 0);
