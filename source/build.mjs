// npm install, then: node build.mjs src.html   (Windows: uses Microsoft Edge and pdftoppm)
// Makes, in the parent folder: <out>.html (one offline file) and <out>.pdf (A4 landscape),
// plus page pictures in .check/ to look at. Prints a list of problems to fix.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import katex from 'katex';
import hljs from 'highlight.js';

const kit = path.dirname(fileURLToPath(import.meta.url)), src = path.resolve(process.argv[2]), dir = path.dirname(kit);
const read = f => fs.readFileSync(f, 'utf8'), nm = f => path.join(kit, 'node_modules', f), problems = [];
let s = read(src);
const meta = JSON.parse(s.match(/^\s*<!--(\{[\s\S]*?\})-->/)[1]);
s = s.replace(/^\s*<!--\{[\s\S]*?\}-->/, '');

const b64 = f => fs.readFileSync(f).toString('base64');
const macros = {};
for (const c of 'abc') {
  macros[`\\c${c}`] = `\\htmlClass{c${c}}{#1}`;                                    // colour only
  macros[`\\u${c}`] = `\\htmlClass{c${c}}{\\underbrace{#1}_{\\text{#2}}}`;          // colour + label below
  macros[`\\o${c}`] = `\\htmlClass{c${c}}{\\overbrace{#1}^{\\text{#2}}}`;           // colour + label above
}
const tex = (t, displayMode) => {
  try { return katex.renderToString(t.trim(), { displayMode, throwOnError: true, trust: true, strict: 'ignore', macros: { ...macros }, output: 'html' }); }
  catch (e) { problems.push('KaTeX: ' + e.message); return `<code>${t.replace(/</g, '&lt;')}</code>`; }
};
// scripts and code are set aside so that tags inside them are never touched
const kept = [], keep = x => `\u0001${kept.push(x) - 1}\u0001`;
s = s.replace(/<script>[\s\S]*?<\/script>/g, m => { kept.push(m); return ''; });
const scripts = kept.splice(0).join('\n');
s = s.replace(/<code-block(?:\s+lang="([\w+]+)")?>\n?([\s\S]*?)\s*<\/code-block>/g, (_, l, c) => keep(`<pre><code>${hljs.highlight(c, { language: l || 'cpp' }).value}</code></pre>`));
s = s.replace(/<eq>([\s\S]*?)<\/eq>/g, (_, t) => keep(`<div class="eq">${tex(t, true)}</div>`));
s = s.replace(/<where>([\s\S]*?)<\/where>/g, (_, t) => `<dl class="lg">${t.trim().split('\n').filter(l => l.trim()).map(l => {
  const [a, ...b] = l.split('::'); if (!b.length) problems.push('<where> line without "::" : ' + l);
  return `<dt>${keep(tex(a, false))}</dt><dd>${b.join('::').trim()}</dd>`;
}).join('')}</dl>`);
s = s.replace(/<m>([\s\S]*?)<\/m>/g, (_, t) => keep(tex(t, false)));
const nav = [];
s = s.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, t) => { const id = 'c' + (nav.length + 1); nav.push(`<a href="#${id}">${t}</a>`); return `<h2 id="${id}">${t}</h2>`; });
s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => kept[i]);

const face = (n, w, f) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${b64(nm('@fontsource/' + f))}) format("woff2")}`;
const css = [
  face('Atkinson Hyperlegible', 400, 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2'),
  face('Atkinson Hyperlegible', 700, 'atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2'),
  face('Schibsted Grotesk', 800, 'schibsted-grotesk/files/schibsted-grotesk-latin-800-normal.woff2'),
  read(nm('katex/dist/katex.min.css')).replace(/src:url\(fonts\/([\w-]+\.woff2)\)[^}]*/g, (_, f) => `src:url(data:font/woff2;base64,${b64(nm('katex/dist/fonts/' + f))}) format("woff2")`),
  read(path.join(kit, 'kit.css')), `:root{--a:${meta.a};--b:${meta.b};--c:${meta.c}}`
].join('\n');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${meta.title}</title>
<style>${css}</style></head><body>
<script>${read(path.join(kit, 'kit.js'))}</script>
<main><header><h1>${meta.title}</h1><nav aria-label="Chapters">${nav.join('')}</nav></header>
${s}</main>
${scripts}
<script>boot()</script></body></html>`;
const out = path.join(dir, meta.out + '.html'), pdf = path.join(dir, meta.out + '.pdf'), chk = path.join(dir, '.check');
fs.writeFileSync(out, html);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-')), url = pathToFileURL(out).href;
const edge = (...a) => execFileSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${prof}`, '--virtual-time-budget=10000', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 });
const dom = edge('--window-size=1100,1400', '--dump-dom', url + '#print'), rep = dom.match(/id="report">([\s\S]*?)<\/script>/);
problems.push(...(rep ? JSON.parse(rep[1]) : ['The page did not finish loading: a script is broken']));
fs.rmSync(pdf, { force: true });
edge('--window-size=1100,1400', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, url + '#print');
fs.rmSync(chk, { recursive: true, force: true }); fs.mkdirSync(chk);
execFileSync('pdftoppm', ['-r', '110', '-png', pdf, path.join(chk, 'page')]);
edge('--window-size=1280,2000', `--screenshot=${path.join(chk, 'screen.png')}`, url);
edge('--window-size=500,2400', `--screenshot=${path.join(chk, 'phone.png')}`, url);
try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
console.log(`${path.basename(pdf)}: ${fs.readdirSync(chk).filter(f => f.startsWith('page')).length} pages, ${Math.round(fs.statSync(out).size / 1024)} KB html`);
console.log(problems.length ? 'PROBLEMS\n- ' + [...new Set(problems)].join('\n- ') : 'No problem found');
