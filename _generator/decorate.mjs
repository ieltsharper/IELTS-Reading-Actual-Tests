// Adds to every Reading passage page of this site: its passage number (the time limit of Test mode),
// ih-modes.js/.css and the picture under the title (_generator/pictures.json). The page builders call it
// after writing the pages; it can also be run on its own (node _generator/decorate.mjs). Running it
// twice changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Compilation folders whose name says the passage (the teacher's files are split that way).
const FOLDERS = {
  'archaeology-p1': 1, 'environment-p1': 1, 'environment-p2': 2, 'food-health-p3': 3, 'history-p1': 1,
  psychology: 1, 'psychology-p3': 3, 'socio-cultural': 3, 'tourism-p1': 1, 'tourism-p2': 2, 'tourism-p3': 3,
};
const SKIP_DIRS = ['node_modules', 'assets', 'data', 'src', 'listening', 'audio', 'img'];

function pagesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (/^[._]/.test(e.name) || SKIP_DIRS.includes(e.name)) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? pagesIn(p) : e.name.endsWith('.html') ? [p] : [];
  });
}

/** File name, folder, printed heading, instructions, then question numbers (1–13, 14–26, 27–40). */
export function passageNumber(rel, html) {
  const file = /-p([123])-/.exec(path.basename(rel));
  if (file) return +file[1];
  const folder = FOLDERS[rel.split('/')[0]];
  if (folder) return folder;
  const head = /class="p-head"[^>]*>(?:<strong>)?\s*(?:READING )?PASSAGE\s*([123])/i.exec(html);
  if (head) return +head[1];
  const said = [...new Set([...html.matchAll(/Reading Passage\s*(?:<[^>]+>)*\s*([123])/gi)].map((m) => m[1]))];
  if (said.length === 1) return +said[0];
  const data = JSON.parse(/id="answer-data">([\s\S]*?)<\/script>/.exec(html)[1]);
  const first = Math.min(...data.questions.flatMap((q) => q.ns));
  return first <= 2 ? 1 : first <= 16 ? 2 : 3;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function figure(rel, pic) {
  const up = '../'.repeat(rel.split('/').length - 1);
  const credit = [pic.author, pic.license].filter(Boolean).join(', ');
  return (
    `<figure class="p-figure${pic.whole ? ' whole' : ''}">` +
    `<img src="${up}assets/img/pics/${esc(pic.file)}" alt="${esc(pic.alt)}" width="${pic.width}" height="${pic.height}">` +
    `<figcaption>${esc(pic.alt)} · <a href="${esc(pic.source)}" target="_blank" rel="noopener">${esc(credit)}, Wikimedia Commons</a></figcaption>` +
    `</figure>`
  );
}

/** Where the picture goes: after the title and its subheading (an all-italic opening line counts as one). */
function headEnd(article) {
  const h1 = article.indexOf('</h1>');
  if (h1 < 0) return -1;
  let end = h1 + 5;
  const next = /^\s*(<p class="standfirst"[^>]*>[\s\S]*?<\/p>|<p class="para"[^>]*>\s*<em>(?:(?!<\/em>)[\s\S]){1,260}<\/em>\s*<\/p>)/;
  for (let m; (m = next.exec(article.slice(end))); ) end += m[0].length;
  return end;
}

export function decorate(root) {
  const listFile = path.join(root, '_generator', 'pictures.json');
  const pictures = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : {};
  const done = { pages: 0, pictures: 0, missing: [] };
  for (const file of pagesIn(root)) {
    const before = fs.readFileSync(file, 'utf8');
    if (!/<body class="[^"]*\breading\b/.test(before) || !before.includes('id="answer-data"')) continue;
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const up = '../'.repeat(rel.split('/').length - 1);
    let html = before.replace(/<figure class="p-figure[\s\S]*?<\/figure>/g, '');

    html = html.replace(/<body class="([^"]*)"(?: data-passage="\d")?>/, `<body class="$1" data-passage="${passageNumber(rel, html)}">`);
    if (!html.includes('assets/ih-modes.css')) html = html.replace('</head>', `<link rel="stylesheet" href="${up}assets/ih-modes.css">\n</head>`);
    if (!html.includes('assets/ih-modes.js'))
      html = html.replace(/<script src="[^"]*assets\/(?:reading|exam)\.js"><\/script>/, (tag) => `${tag}\n<script src="${up}assets/ih-modes.js"></script>`);
    // The picture's caption is not passage text: saved highlights must not count it.
    html = html.replace(/data-skip="([^"]*)"/, (all, skip) => (skip.includes('.p-figure') ? all : `data-skip="${skip}, .p-figure"`));

    const pic = pictures[rel];
    if (pic) {
      // Put in without any extra white space, so saved highlights keep their place.
      html = html.replace(/(<article class="passage[^"]*">)([\s\S]*?)(<\/article>)/, (all, open, body, close) => {
        const at = headEnd(body);
        return at < 0 ? all : open + body.slice(0, at) + figure(rel, pic) + body.slice(at) + close;
      });
      done.pictures++;
    } else done.missing.push(rel);
    done.pages++;
    if (html !== before) fs.writeFileSync(file, html);
  }
  return done;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const done = decorate(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`${done.pages} passage pages, ${done.pictures} with a picture, ${done.missing.length} without.`);
}
