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
  t4: 'susceptibility-contrast', sum: 'summary', t5: 'review', t6: 'image-quality', t7: 'clinical', t8: 'k-space', t9: 'sequences', t10: 'sequences-artifacts', t11: 'fat-suppression', t12: 'diffusion', t13: 'summary-k-space', t14: 'epi-contrast', t15: 'flow', t16: 'swi',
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

// ── 페이지별 목차: 장(h2)·절(h3)·질문(.q)을 모아 옆 목차를 만든다. id가 없으면 붙인다.
const plain = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function buildToc(t) {
  const items = [];
  let n = 0;
  const mark = seg => seg.replace(/<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>|<div class="q"([^>]*)>([\s\S]*?)<\/div>/g,
    (all, tag, attrs, inner, qAttrs, qInner) => {
      const kind = tag || 'q';
      const a = tag ? attrs : qAttrs;
      const text = plain(tag ? inner : qInner);
      if (!text) return all;
      let id = (a.match(/\sid="([^"]+)"/) || [])[1];
      let out = all;
      if (!id) {
        id = `${t.id}-n${++n}`;
        out = tag ? `<${tag}${attrs} id="${id}">${inner}</${tag}>` : `<div class="q"${qAttrs} id="${id}">${qInner}</div>`;
      }
      items.push({ kind, id, text });
      return out;
    });
  // 스크립트 안의 글자는 건드리지 않는다
  t.body = t.body.split(/(<script[\s\S]*?<\/script>)/).map((seg, i) => (i % 2 ? seg : mark(seg))).join('');
  // 장 아래에 절을 묶는다. 절이 거의 없는 장은 질문을 대신 보여 준다.
  const chapters = [];
  for (const it of items) {
    if (it.kind === 'h2' || !chapters.length) chapters.push({ ...(it.kind === 'h2' ? it : { id: '', text: '' }), h3: [], q: [], all: [] });
    if (it.kind === 'h2') continue;
    const c = chapters[chapters.length - 1];
    c[it.kind].push(it); c.all.push(it);
  }
  const short = s => s.replace(/\s*\(\d{1,2}\/\d{1,2}[^)]*\)\s*$/, '');
  const li = (it, cls) => `<li${cls ? ` class="${cls}"` : ''}><a href="#${it.id}">${short(it.text)}</a></li>`;
  t.toc = chapters.map(c => {
    const kids = c.h3.length >= 3 ? c.h3 : c.all;
    const sub = kids.length ? `<ol>${kids.map(k => li(k, k.kind === 'q' ? 'tq' : '')).join('')}</ol>` : '';
    return c.id ? `<li class="ch"><a href="#${c.id}">${short(c.text)}</a>${sub}</li>` : kids.map(k => li(k, 'ch')).join('');
  }).join('');
  t.tocCount = items.length;
}
for (const t of tabs) { buildToc(t); t.ids = new Set([...t.body.matchAll(/\sid="([^"]+)"/g)].map(x => x[1])); }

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
/* ── 목차·현재 위치 (build.mjs) ── */
.topbar{position:sticky;top:0;z-index:20;background:var(--bg);border-bottom:1px solid var(--border);margin:8px 0 16px}
.topbar .tabbar{position:static;border-bottom:0;margin:0;padding:10px 0 6px}
.where{display:flex;align-items:center;gap:8px;width:100%;font:inherit;font-size:13px;color:var(--text-secondary);background:none;border:0;padding:2px 0 8px;text-align:left;cursor:default;min-height:26px}
.where b{color:var(--accent);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto;max-width:50%;min-width:0}
.where .sec{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1 1 0;color:var(--text-primary)}
.where i{font-style:normal;color:var(--text-muted)}
.where .ico{display:none}
h2,h3,.q{scroll-margin-top:calc(var(--top-h,96px) + 14px)}
.side{font-size:13.5px;line-height:1.5}
.side-t{margin:0 0 8px;font-weight:700;font-size:12px;letter-spacing:.04em;color:var(--text-muted)}
.side ol{list-style:none;margin:0;padding:0}
.side li.ch{margin:0 0 2px}
.side a{display:block;padding:5px 10px;border-left:3px solid transparent;border-radius:0 6px 6px 0;color:var(--text-secondary);text-decoration:none}
.side a:hover{background:var(--bg-neutral);color:var(--text-primary)}
.side li.ch>a{font-weight:600;color:var(--text-primary)}
.side li.ch>ol a{padding-left:20px;font-size:13px}
.side li.tq a{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.side a[aria-current="true"]{border-left-color:var(--accent);background:var(--accent-soft);color:var(--accent);font-weight:600}
.js .side li.ch:not(.on)>ol{display:none}
.toc-btn{display:none}
.side-x{display:none}
@media (min-width:1140px){
  main{margin-left:max(300px,calc(50% - 260px));margin-right:auto}
  .side{position:fixed;top:0;left:max(16px,calc(50% - 560px));width:264px;height:100vh;overflow-y:auto;padding:36px 6px 40px 0;scrollbar-width:thin}
}
@media (max-width:1139.98px){
  .where{cursor:pointer}
  .where .ico{display:inline;color:var(--accent);font-weight:700;white-space:nowrap}
  .toc-btn{display:flex;align-items:center;gap:6px;position:fixed;right:16px;bottom:18px;z-index:40;font:inherit;font-size:14px;font-weight:600;padding:10px 16px;border-radius:999px;border:1px solid var(--accent);background:var(--accent);color:var(--bg);box-shadow:0 4px 14px rgba(0,0,0,.22);cursor:pointer}
  .side{display:none;position:fixed;z-index:50;top:0;right:0;bottom:0;width:min(88vw,360px);overflow-y:auto;background:var(--surface-2);border-left:1px solid var(--border-strong);box-shadow:-8px 0 30px rgba(0,0,0,.25);padding:16px 12px 40px 6px}
  .toc-open .side{display:block}
  .toc-open::before{content:"";position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.35)}
  .side-x{display:block;margin:0 0 8px auto;font:inherit;font-size:13px;padding:6px 12px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg);color:var(--text-primary);cursor:pointer}
  .side a{padding:8px 10px}
}
@media print{.side,.toc-btn,.where{display:none}}
`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2c6b8a"/><ellipse cx="32" cy="24" rx="17" ry="5" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity=".8"/><path d="M32 52 L45 22" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="52" r="5" fill="#fff"/></svg>\n`;

const tocJs = `// 목차: 현재 위치 표시, 휴대폰에서 열고 닫기 (build.mjs가 만든 파일)
(function(){
  var root=document.documentElement, side=document.getElementById('side');
  if(!side) return;
  root.classList.add('js');
  var top=document.querySelector('.topbar'), where=document.getElementById('where'), btn=document.getElementById('tocbtn');
  var links=[].slice.call(side.querySelectorAll('a[href^="#"]'));
  var targets=links.map(function(a){return document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));});
  var cur=-2;
  function topH(){var h=top?top.getBoundingClientRect().height:0; root.style.setProperty('--top-h',h+'px'); return h;}
  function label(a){return a?a.textContent:'';}
  function spy(){
    var line=topH()+48, idx=-1;
    for(var i=0;i<targets.length;i++){ if(targets[i] && targets[i].getBoundingClientRect().top<=line) idx=i; }
    if(idx===cur) return; cur=idx;
    links.forEach(function(a){a.removeAttribute('aria-current');});
    [].forEach.call(side.querySelectorAll('li.on'),function(li){li.classList.remove('on');});
    var a=links[idx], ch=a?a.closest('li.ch'):null;
    if(a){ a.setAttribute('aria-current','true'); if(ch) ch.classList.add('on');
      if(side.offsetParent!==null && a.scrollIntoView) a.scrollIntoView({block:'nearest'}); }
    if(where){
      var chA=ch?ch.querySelector('a'):null, b=where.querySelector('b'), sp=where.querySelector('.sec');
      b.textContent=label(chA)||where.getAttribute('data-page');
      sp.textContent=(a && a!==chA)?label(a):'';
      where.querySelector('i').style.display=sp.textContent?'':'none';
    }
  }
  var tick=false;
  addEventListener('scroll',function(){ if(!tick){tick=true; requestAnimationFrame(function(){tick=false; spy();});} },{passive:true});
  addEventListener('resize',spy);
  function land(){ topH(); if(location.hash.length>1){ var el=document.getElementById(decodeURIComponent(location.hash.slice(1))); if(el) el.scrollIntoView(); } cur=-2; spy(); }
  addEventListener('load',land); addEventListener('hashchange',function(){cur=-2; spy();}); spy();
  function open(v){ root.classList.toggle('toc-open',v); if(btn) btn.setAttribute('aria-expanded',v?'true':'false'); }
  var narrow=function(){return matchMedia('(max-width:1139.98px)').matches;};
  if(btn) btn.addEventListener('click',function(){open(!root.classList.contains('toc-open'));});
  if(where) where.addEventListener('click',function(){ if(narrow()) open(true); });
  var x=document.getElementById('tocx'); if(x) x.addEventListener('click',function(){open(false);});
  side.addEventListener('click',function(e){ if(e.target.closest('a')) open(false); });
  document.addEventListener('click',function(e){ if(root.classList.contains('toc-open') && !e.target.closest('#side,#tocbtn,#where')) open(false); });
  addEventListener('keydown',function(e){ if(e.key==='Escape') open(false); });
})();
`;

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

<div class="topbar">
<nav class="tabbar" aria-label="장 묶음">${nav}</nav>
${t.toc ? `<button type="button" class="where" id="where" data-page="${esc(t.label)}" aria-label="현재 위치, 목차 열기"><span class="ico">☰ 목차</span><b>${t.label}</b><i>›</i><span class="sec"></span></button>` : ''}
</div>
<section class="tabpane" id="tab-${t.id}">
${relink(t.body, t)}
${pn}
</section>
<footer class="foot">${siteTitle}</footer>
</main>
${t.toc ? `<nav class="side" id="side" aria-label="이 페이지 목차"><button type="button" class="side-x" id="tocx">닫기 ✕</button><p class="side-t">이 페이지 목차 · ${t.label}</p><ol>${t.toc}</ol></nav>
<button type="button" class="toc-btn" id="tocbtn" aria-controls="side" aria-expanded="false">☰ 목차</button>
<script src="assets/toc.js"></script>` : ''}
</body>
</html>
`;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'assets', 'style.css'), css + '\n' + extraCss);
fs.writeFileSync(path.join(OUT, 'assets', 'common.js'), commonJs + '\n');
fs.writeFileSync(path.join(OUT, 'assets', 'favicon.svg'), favicon);
fs.writeFileSync(path.join(OUT, 'assets', 'toc.js'), tocJs);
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
