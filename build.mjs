// MRI 물리 공부 노트: 아티팩트 단일 HTML(index.html) → 멀티페이지 정적 사이트(docs/)
// 사용: node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'index.html'); // 아티팩트 원본(단일 HTML). 이 파일만 바꿔서 올리면 된다
const OUT = path.join(ROOT, 'docs'); // 깃허브가 올릴 때마다 자동으로 다시 만든다(.github/workflows/pages.yml)

// 탭 id → 파일명. 여기에 없는 새 탭이 생기면 "<탭id>.html"로 자동 생성된다.
const SLUGS = {
  start: 'index', t1: 'basics', t2: 'signal', t3: 'phase-position',
  t4: 'susceptibility-contrast', sum: 'summary', t5: 'review', t6: 'image-quality', t7: 'clinical', t8: 'k-space',
};

const html = fs.readFileSync(SRC, 'utf8');
const must = (m, what) => { if (!m) throw new Error('원본에서 찾지 못함: ' + what); return m; };

// ── 머리 부분: 스타일·공용 스크립트·글꼴 링크
const head = must(html.match(/<head>([\s\S]*?)<\/head>/), '<head>')[1];
const css = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1].trim()).join('\n\n');
const commonJs = [...head.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1].trim()).join('\n\n');
const fontLinks = [...head.matchAll(/<link[^>]+>/g)].map(m => m[0]).join('\n');
const siteTitle = must(head.match(/<title>([\s\S]*?)<\/title>/), '<title>')[1].trim();
const subText = (html.match(/<p class="sub">([\s\S]*?)<\/p>/) || [, ''])[1].trim();

// ── 탭 목록과 각 탭 본문
const tabbar = must(html.match(/<div class="tabbar"[^>]*>([\s\S]*?)<\/div>/), '탭 막대')[1];
const tabs = [...tabbar.matchAll(/<button[^>]*data-tab="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)]
  .map(m => ({ id: m[1], label: m[2].trim() }));
if (!tabs.length) throw new Error('탭이 하나도 없음');

for (const t of tabs) {
  const m = must(html.match(new RegExp(`<section class="tabpane" id="tab-${t.id}"[^>]*>([\\s\\S]*?)</section>`)), '탭 본문 ' + t.id);
  // 맨 끝의 이전/다음 버튼 줄은 링크로 새로 만든다
  t.body = m[1].replace(/<div class="pn">(?:(?!<div)[\s\S])*?<\/div>\s*$/, '').trim();
  t.file = (SLUGS[t.id] || t.id) + '.html';
  t.ids = new Set([...t.body.matchAll(/\sid="([^"]+)"/g)].map(x => x[1]));
}

// ── 다른 페이지에 있는 앵커는 "페이지.html#id"로 바꾼다
const pageOf = id => tabs.find(t => t.ids.has(id));
const relink = (body, self) => body.replace(/href="#([^"]+)"/g, (all, id) => {
  const p = pageOf(id);
  return p && p !== self ? `href="${p.file}#${id}"` : all;
});

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const extraCss = `
/* ── 사이트용 추가 스타일 (build.mjs) ── */
.site{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
.site a.home{font-family:var(--font-display);font-size:18px;color:var(--text-primary);text-decoration:none}
.site a.home:hover{color:var(--accent)}
.tabbar a{font-size:14px;padding:6px 12px;border-radius:999px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text-primary);text-decoration:none}
.tabbar a:hover{background:var(--bg-neutral)}
.tabbar a[aria-current="page"]{background:var(--accent);border-color:var(--accent);color:var(--bg)}
.tabpane{display:block}
.pn a{font-size:14px;padding:8px 14px;border-radius:10px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--accent);text-decoration:none}
.pn a:hover{background:var(--bg-neutral)}
footer.foot{margin-top:28px;font-size:13px;color:var(--text-muted)}
html{scroll-behavior:smooth}
@media (max-width:520px){.tabbar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.tabbar a{white-space:nowrap}}
@media print{.tabbar,.pn,.btns,.ctl{display:none}}
`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2c6b8a"/><ellipse cx="32" cy="24" rx="17" ry="5" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity=".8"/><path d="M32 52 L45 22" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="52" r="5" fill="#fff"/></svg>\n`;

function page(t, i) {
  const isHome = i === 0;
  const prev = tabs[i - 1], next = tabs[i + 1];
  const title = isHome ? siteTitle : `${t.label} · ${siteTitle}`;
  const desc = isHome ? subText : strip(t.body).slice(0, 150);
  const nav = tabs.map(x => `<a href="${x.file === 'index.html' ? './' : x.file}"${x === t ? ' aria-current="page"' : ''}>${x.label}</a>`).join('');
  const header = isHome
    ? `<header class="top">\n<h1>${siteTitle}</h1>\n<p class="sub">${subText}</p>\n</header>`
    : `<header class="top site">\n<a class="home" href="./">${siteTitle}</a>\n<p class="sub">${t.label}</p>\n</header>`;
  const pn = `<div class="pn">${prev ? `<a href="${prev.file === 'index.html' ? './' : prev.file}">← ${prev.label}</a>` : '<span></span>'}${next ? `<a href="${next.file}">${next.label} →</a>` : '<span></span>'}</div>`;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="article">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
${fontLinks}
<link rel="stylesheet" href="assets/style.css">
<script src="assets/common.js"></script>
</head>
<body>
<main>
${header}

<nav class="tabbar" aria-label="장 묶음">${nav}</nav>
<section class="tabpane" id="tab-${t.id}">
${relink(t.body, t)}
${pn}
</section>
<footer class="foot">${siteTitle}</footer>
</main>
</body>
</html>
`;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'assets', 'style.css'), css + '\n' + extraCss);
fs.writeFileSync(path.join(OUT, 'assets', 'common.js'), commonJs + '\n');
fs.writeFileSync(path.join(OUT, 'assets', 'favicon.svg'), favicon);
tabs.forEach((t, i) => fs.writeFileSync(path.join(OUT, t.file), page(t, i)));
fs.writeFileSync(path.join(OUT, '404.html'), `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>페이지를 찾을 수 없어요 · ${esc(siteTitle)}</title><style>body{font-family:sans-serif;max-width:640px;margin:15vh auto;padding:0 20px;line-height:1.7}</style></head><body><main><h1>페이지를 찾을 수 없어요</h1><p><a href="./">${siteTitle} 처음으로</a></p></main></body></html>\n`);

fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

// ── 검증: 내부 링크가 전부 실제 앵커를 가리키는지
let bad = 0;
for (const t of tabs) {
  const out = fs.readFileSync(path.join(OUT, t.file), 'utf8');
  for (const m of out.matchAll(/href="([\w-]*\.html)?#([^"]+)"/g)) {
    const target = m[1] ? tabs.find(x => x.file === m[1]) : t;
    if (!target || !target.ids.has(m[2])) { bad++; console.warn(`끊긴 링크: ${t.file} → ${m[0]}`); }
  }
}
console.log(tabs.map(t => `${t.file.padEnd(30)} ${t.label}`).join('\n'));
console.log(`\n페이지 ${tabs.length}개 생성 → ${OUT}${bad ? `  (끊긴 링크 ${bad}개)` : '  (내부 링크 모두 정상)'}`);
