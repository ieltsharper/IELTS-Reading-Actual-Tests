// "Hướng dẫn One-Shot" and "Từ vựng học thuật" of a passage, from their source files:
//   strategy/<topic>/<slug>.json (format: see oneshot-apply.mjs) and vocab/<topic>/<slug>.json
//   { "awl": [{ word, forms: [..], sublist, vi, context: "…text **word** text…" }],
//     "collocations": [{ collocation, forms: [..], vi }] }
// Added at build time, so rebuilding data/*.json from the original files never loses them.
// A passage whose data already has a guide or a vocabulary list keeps its own.
import fs from 'node:fs';
import path from 'node:path';

const T = (t, o = {}) => ({ t, ...o });
const P = (runs, extra = {}) => ({ type: 'p', runs: runs.map((r) => (typeof r === 'string' ? T(r) : r)), ...extra });
const H = (t) => ({ type: 'h', runs: [T(t)] });

export function renderStrategy(g) {
  const out = [H('Bước 1 – Đọc tiêu đề, nắm chủ đề'), P([g.step1])];
  out.push(H('Bước 2 – Phân loại câu hỏi'));
  out.push({ type: 'table', rows: g.types.map((r) => r.map((c) => [P([c])])) });
  if (g.typesNote) out.push(P([g.typesNote]));
  out.push(H('Bước 3 – Đọc One-Shot: đến đoạn nào chốt hết câu hỏi của đoạn đó'));
  for (const w of g.walk) {
    out.push(P([T(`${w.para} – `, { b: true }), w.idea]));
    for (const a of w.answers || []) {
      const runs = [T(`Câu ${a.q} → ${a.ans}. `, { b: true }), a.how];
      if (a.quote) runs.push(T(` Trích: "${a.quote}"`, { i: true }));
      out.push(P(runs, { list: true }));
    }
    if (w.note) out.push(P([T('Lưu ý: ', { b: true }), w.note], { list: true }));
  }
  if (g.tips?.length) {
    out.push(H('Bẫy cần tránh'));
    for (const t of g.tips) out.push(P([t], { list: true }));
  }
  return out;
}

const cell = (text) => [P([text])];
/** "a **b** c" -> runs with b in bold. */
const marked = (text) => [P(text.split('**').map((t, i) => (i % 2 ? T(t, { b: true }) : t)).filter((r) => r.t !== '' && r !== ''))];

export function renderVocab(v) {
  const table = (head, rows) => ({ type: 'table', rows: [head.map(cell), ...rows] });
  const out = [];
  const part = (name, items, head, row) => {
    out.push(H(items.length ? `${name} (${items.length} mục)` : name));
    out.push(items.length ? table(head, items.map(row)) : P(['Không có.']));
  };
  part('A. Academic Word List', v.awl, ['Dạng xuất hiện trong bài', 'Sublist', 'Nghĩa tiếng Việt', 'Ngữ cảnh trong bài'], (x) => [
    cell(x.forms.join(', ')),
    cell(String(x.sublist)),
    cell(x.vi),
    marked(x.context),
  ]);
  part('B. Academic Collocations', v.collocations, ['Collocation trong list', 'Cách xuất hiện trong bài', 'Nghĩa'], (x) => [
    cell(x.collocation),
    cell(x.forms.join(', ')),
    cell(x.vi),
  ]);
  return out;
}

/** topic data -> the same data with the guides and vocabulary lists that have a source file. */
export function withStudy(data, root) {
  const read = (kind, slug) => {
    const f = path.join(root, '_generator', kind, data.slug, `${slug}.json`);
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  };
  return {
    ...data,
    passages: data.passages.map((p) => {
      const guide = p.strategy?.length ? null : read('strategy', p.slug);
      const vocab = p.vocab?.length ? null : read('vocab', p.slug);
      return { ...p, ...(guide && { strategy: renderStrategy(guide) }), ...(vocab && { vocab: renderVocab(vocab) }) };
    }),
  };
}
