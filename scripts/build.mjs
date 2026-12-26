// 정적 사이트 빌드: data/*.json + src/* → dist/
// 실행: node scripts/build.mjs
// 환경변수 SITE_URL을 바꾸면 canonical·og:image·sitemap 주소가 바뀝니다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeCheckup, normalizeProfile, sexLabel, aidLabel, profileKey } from '../src/engine.js';
import { renderResult, renderGenrankLinks, esc, STAMP_TEXT } from '../src/render.js';
import { createAiContext, attachAi } from '../src/ai-alerts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SRC = path.join(ROOT, 'src');
const PUBLIC = path.join(ROOT, 'public');

const SITE_URL = (process.env.SITE_URL || 'https://wkahd1746-cmd.github.io/genrank-muryo-dojang/').replace(/\/?$/, '/');
const BUILD_DATE = '2026-12-24';

const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/checkup-rules-2027.json'), 'utf8'));
const publicSnapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/genrank-public-snapshot.json'), 'utf8'));
const livePath = path.join(ROOT, 'data/genrank-live-snapshot.json');
const snapshot = fs.existsSync(livePath) ? JSON.parse(fs.readFileSync(livePath, 'utf8')) : publicSnapshot;
const fetchFailed = fs.existsSync(path.join(ROOT, 'data/fetch-failed.json'));
const auditPath = path.join(ROOT, 'data/genrank-answer-audit.json');
const answerAudit = fs.existsSync(auditPath) ? JSON.parse(fs.readFileSync(auditPath, 'utf8')) : null;

const aiCtx = createAiContext(snapshot, answerAudit);
const withAi = (result) => attachAi(result, aiCtx);
const qBySlug = new Map(snapshot.questions.map((q, i) => [q.slug, { ...q, no: i + 1 }]));
const qUrlOf = (slug) => qBySlug.get(slug)?.url || '';
const entityUrlByName = new Map(snapshot.category.ranking.map((c) => [c.name, c.entityUrl]));

const SITE_NAME = '무료 도장';
const SOURCE_LINE = '출처: GenRank.com';

// ---------- 유틸 ----------
const abs = (p = '') => new URL(p, SITE_URL).toString();
function write(rel, content) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function rmrf(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}
function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}
function centerSlug(entityUrl) {
  if (!entityUrl) return '';
  try {
    return decodeURIComponent(entityUrl.split('/e/')[1]).replace(/\/+$/, '');
  } catch (_) {
    return entityUrl.split('/e/')[1] || '';
  }
}
function jsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
function f1(n) {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—';
  return Number(n).toFixed(1);
}
function itemBySlug(slug) {
  return rules.items.find((i) => i.slug === slug);
}
function sourceById(id) {
  return rules.meta.sources.find((s) => s.id === id);
}
function panelName(id) {
  return snapshot.panel.find((p) => p.id === id)?.name || id;
}
function panelWeight(id) {
  return snapshot.panel.find((p) => p.id === id)?.weight;
}

const topCenters = snapshot.category.ranking.filter((c) => c.rank <= 30);
const centerPaths = new Set(topCenters.map((c) => centerSlug(c.entityUrl)));
function centerHref(root, name) {
  const c = snapshot.category.ranking.find((x) => x.name === name);
  const slug = c && centerPaths.has(centerSlug(c.entityUrl)) ? centerSlug(c.entityUrl) : null;
  return slug ? `${root}center/${encodeURIComponent(slug)}/` : null;
}

// ---------- 공통 껍데기 ----------
function pageShell({
  root,
  title,
  desc,
  canonicalPath,
  ogImage = 'og/home.png',
  body,
  jsonLd = [],
  extraHead = '',
  scripts = '',
  bodyClass = '',
}) {
  const canonical = abs(canonicalPath);
  const og = abs(ogImage);
  const ld = jsonLd.map((o) => `<script type="application/ld+json">${jsonForScript(o)}</script>`).join('\n');
  return `<!doctype html>
<html lang="ko-KR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="theme-color" content="#f2ecdd">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(og)}">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="${root}assets/styles.css">
${ld}
${extraHead}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<a class="skip-link" href="#main">본문으로 건너뛰기</a>
<header class="site-head">
  <div class="wrap head-in">
    <a class="brand" href="${root}index.html" aria-label="무료 도장 첫 화면">
      <span class="brand-seal" aria-hidden="true">무료</span>
      <span class="brand-name">무료 도장</span>
    </a>
    <nav class="site-nav" aria-label="주요 메뉴">
      <a href="${root}index.html#ai">AI가 부른 곳</a>
      <a href="${root}index.html#tests">무료 항목</a>
      <a href="${root}index.html#how">할 일</a>
      <a href="${root}about/">기준·한계</a>
    </nav>
    <p class="source-tag"><strong>${SOURCE_LINE}</strong><br>측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)}</p>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <div class="wrap foot-grid">
    <div>
      <p class="foot-brand">무료 도장</p>
      <p>AI가 추천한 검진 중, 국가가 돈을 안 받고 해 주는 검사만 도장이 찍히는 2027년 국가건강검진 수검표입니다.</p>
      <p class="foot-source">${SOURCE_LINE}</p>
    </div>
    <div>
      <h3>자료</h3>
      <ul class="foot-links">
        <li><a href="${root}index.html#ai">AI 6곳이 부른 검진센터 (${esc(snapshot.week)})</a></li>
        <li><a href="${root}week/${encodeURIComponent(snapshot.week)}/">측정 주 ${esc(snapshot.week)} 스냅샷</a></li>
        <li><a href="${root}index.html#tests">무료 항목 ${rules.items.length}개</a></li>
        <li><a href="${root}about/">기준·계산 방법</a></li>
        <li><a href="${root}limits/">한계와 확인할 것</a></li>
      </ul>
    </div>
    <div>
      <h3>국가검진 기준</h3>
      <ul class="foot-links">
        <li><a href="https://www.nhis.or.kr/nhis/healthin/wbhaca04500m01.do" target="_blank" rel="noopener">공단 건강검진 실시안내 ↗</a></li>
        <li><a href="https://www.nhis.or.kr/nhis/healthin/retrieveExmdAdminSearch.do" target="_blank" rel="noopener">검진기관 찾기 ↗</a></li>
        <li><a href="https://www.mohw.go.kr/menu.es?mid=a10706050300" target="_blank" rel="noopener">복지부 국가암검진사업 ↗</a></li>
      </ul>
      <p>국가검진 기준 확인일 ${rules.meta.verifiedAtText} · 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</p>
    </div>
  </div>
</footer>
${scripts}
</body>
</html>
`;
}

function breadcrumb(root, trail) {
  return `<nav class="breadcrumb" aria-label="위치">${trail.map((t, i) => {
    const part = i === 0 ? `<a href="${root}index.html">${esc(t.label)}</a>` : t.href ? `<a href="${t.href}">${esc(t.label)}</a>` : `<span aria-current="page">${esc(t.label)}</span>`;
    return (i ? '<span>/</span>' : '') + part;
  }).join('')}</nav>`;
}

// ---------- 홈 ----------
function renderAuditHtml() {
  const a = answerAudit;
  if (!snapshot.apiConnected || !a || !Array.isArray(a.rows) || !a.rows.length) return '';
  const t = a.totals;
  const checks = a.checks.map((c) => `<div class="audit-check"><span class="audit-k">${esc(c.value)}</span><span class="audit-l">${esc(c.label)}</span>${c.note ? `<span class="audit-n">${esc(c.note)}</span>` : ''}</div>`).join('');
  const issues = a.issues.map((is) => {
    const defFlag = is.exampleFlag || is.flag;
    const pool = a.rows.filter((r) => r.flags.includes(defFlag));
    const withoutAsk = pool.filter((r) => !r.flags.includes('no-entity'));
    const ex = (withoutAsk.length ? withoutAsk : pool).slice(0, 2);
    const exHtml = ex.map((r) => `<li><span class="audit-src">Q${r.q} · ${esc(r.modelLabel)} <a class="gr-ref" data-genrank-link="question" href="${esc(qUrlOf(r.qslug))}" target="_blank" rel="noopener">GenRank.com Q${r.q} 원문 ↗</a></span>${r.quote ? `<q>${esc(r.quote)}</q>` : ''}</li>`).join('');
    return `<li class="audit-issue audit-issue--${esc(is.severity)}">
      <div class="audit-issue-head"><span class="audit-sev">${esc(is.severityLabel)}</span><strong>${esc(is.title)}</strong><span class="audit-count">${is.count} / ${is.of}답</span></div>
      <p>${esc(is.basis)}</p>
      ${exHtml ? `<ul class="audit-examples">${exHtml}</ul>` : ''}
      ${is.note ? `<p class="audit-issue-note">${esc(is.note)}</p>` : ''}
    </li>`;
  }).join('');
  const flagLabel = a.flagLabels || {};
  const rowsHtml = a.rows.map((r) => {
    const tests = r.tests.length ? esc(r.tests.slice(0, 4).join(', ')) + (r.tests.length > 4 ? ` 외 ${r.tests.length - 4}` : '') : '—';
    const flags = r.flags.length ? esc(r.flags.map((f) => flagLabel[f] || f).join(' · ')) : '—';
    const verdict = r.verdict === 'issue' ? '<span class="vchip vchip--issue">어긋남</span>' : r.verdict === 'note' ? '<span class="vchip vchip--note">참고</span>' : '<span class="vchip">통과</span>';
    const q = qBySlug.get(r.qslug);
    return `<li class="audit-row audit-row--${esc(r.verdict)}" data-q="${r.q}">
      <div class="audit-row-head"><a class="audit-q" href="./ai/${r.qslug}/">Q${r.q}</a><strong>${esc(r.modelLabel)}</strong><span class="audit-meta">${r.chars}자 · 기관 ${r.entities}곳</span>${verdict}</div>
      <div class="audit-row-body"><span><b>검사</b>${tests}</span><span><b>표시</b>${flags}</span><span class="audit-row-gr"><b>원문</b><a class="gr-ref" data-genrank-link="question" href="${esc(q ? q.url : snapshot.category.weekUrl)}" target="_blank" rel="noopener">GenRank.com Q${r.q} 원문 ↗</a><span class="gr-week">${esc(snapshot.week)}주</span></span></div>
    </li>`;
  }).join('');
  return `<div class="audit" id="audit">
    <h3>원문 답변 검수 — ${t.answers}답 전수 대조</h3>
    <p class="audit-lead">GenRank.com API v2 <code>/questions/results</code>로 받은 ${esc(a.week)}주 원문 ${t.answers}답(질문 ${t.questions}개 × AI ${t.models}곳)을 2027 국가검진 규칙과 하나씩 대조했습니다. 글자 수 ${t.charsMin}~${t.charsMax}자(중간값 ${t.charsMedian}자), 기관 이름 ${t.entityMentions}회·서로 다른 이름 ${t.entityDistinct}곳. 판정 규칙은 <code>scripts/audit_answers.mjs</code>, 결과 전체는 <code>data/genrank-answer-audit.json</code>에 있습니다. 각 행의 <strong>GenRank.com Q번호 원문</strong>을 누르면 그 답이 나온 질문 페이지로 갑니다.</p>
    <div class="audit-checks">${checks}</div>
    <h4 class="audit-h">검증된 어긋남·빠진 내용</h4>
    <ol class="audit-issues">${issues}</ol>
    <details class="audit-table-wrap">
      <summary>검수 표 펼치기 — ${t.answers}답 전수 (질문·AI·글자 수·찾은 검사·판정)</summary>
      <ul class="audit-rows">${rowsHtml}</ul>
    </details>
    <p class="table-note">‘어긋남’은 2027년 기준과 직접 어긋나는 답, ‘참고’는 국가검진 경로 누락·비용 미표시·지역 되묻기·공공기관 이름 없음 같은 빠진 내용입니다. 모든 수치는 원문에 없는 것을 0으로 셉니다.</p>
  </div>`;
}

function renderTestMentionsHtml() {
  const tm = snapshot.testMentions;
  if (snapshot.apiConnected && tm && Array.isArray(tm.rows) && tm.rows.length) {
    const rows = tm.rows.slice(0, 14).map((r) => {
      const q = r.example?.question ? qBySlug.get(r.example.question) : null;
      const gr = q
        ? `<a class="gr-ref" data-genrank-link="question" href="${esc(q.url)}" target="_blank" rel="noopener" title="${esc(q.text)}">GenRank.com Q${q.no} ↗</a>`
        : `<a class="gr-ref" data-genrank-link="week" href="${esc(snapshot.category.weekUrl)}" target="_blank" rel="noopener">GenRank.com ${esc(snapshot.week)}주차 ↗</a>`;
      return `<tr data-test="${esc(r.id)}"><td>${esc(r.name)}</td><td>${esc(r.kindLabel || r.kind || '')}</td><td class="num">${r.answers} / ${tm.totalAnswers}</td><td class="gr-col">${gr}</td></tr>`;
    }).join('');
    const more = tm.rows.length > 14 ? `<p class="table-note">위 14종 외 ${tm.rows.length - 14}종은 <code>data/genrank-live-snapshot.json</code>의 <code>testMentions.rows</code>에 있습니다.</p>` : '';
    const zero = Array.isArray(tm.zeroTests) && tm.zeroTests.length ? `<p class="table-note">원문에서 한 번도 나오지 않은 사전 항목 ${tm.zeroTests.length}종: ${esc(tm.zeroTests.join(', '))} — <a class="gr-ref" data-genrank-link="week" href="${esc(snapshot.category.weekUrl)}" target="_blank" rel="noopener">GenRank.com ${esc(snapshot.week)}주차 원문 ↗</a></p>` : '';
    return `<div class="pending">
      <div class="pending-seal">API 연결됨</div>
      <div>
        <span class="live-tag">원문 답변 자동 집계 · 답변 ${tm.totalAnswers}개 · 사전 v${esc(String(tm.dictionaryVersion || 1))}</span>
        <h3>AI가 말한 검사 vs 국가 무료 항목</h3>
        <p>${esc(tm.summary || `질문 ${tm.questionCount}개 · 답변 ${tm.totalAnswers}개에서 검사 이름을 뽑았습니다.`)}</p>
        <table class="ledger mention-table testmention-table">
          <thead><tr><th>검사 이름</th><th>국가검진 대조</th><th class="num">말한 답변</th><th class="gr-col">근거 질문</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${more}
        ${zero}
        ${renderAuditHtml()}
      </div>
    </div>`;
  }
  return `<div class="pending" id="pending-analysis">
    <div class="pending-seal">API 연결 전</div>
    <div>
      <h3>아직 비어 있는 칸 — AI가 권한 “검사 이름”</h3>
      <p>GenRank.com 공개 페이지에는 AI 답변에 나온 <strong>업체·기관 이름</strong>까지 공개됩니다. “위내시경·수면내시경·뇌 MRI”처럼 <strong>검사 이름이 국가 무료 항목인지 대조하는 표</strong>는 API 키를 연결해 질문 8개의 원문 답변(<code>response_text</code>)을 받은 뒤 이 자리에 자동으로 들어갑니다. 지금은 숫자를 지어내지 않습니다.</p>
      <ul>
        <li>API 연결 후 ① 질문 8개 × AI 6곳 원문에서 검사 이름 추출</li>
        <li>② ‘국가검진 대상·출생연도 홀짝·무료’를 말한 답변 수 세기</li>
        <li>③ 무료 항목과 비급여 정밀검사(수면내시경·뇌 MRI·심장 CT 등) 비율</li>
      </ul>
    </div>
  </div>`;
}

function homeBody() {
  const root = './';
  const cat = snapshot.category;
  const week = snapshot.week;
  const tm = snapshot.testMentions || null;
  const tmRow = (id) => (tm && Array.isArray(tm.rows) ? tm.rows.find((r) => r.id === id) : null);
  const colonN = tmRow('대장내시경')?.answers ?? 0;
  const fitN = tm && Array.isArray(tm.zeroTests) && tm.zeroTests.includes('분변잠혈검사') ? 0 : tmRow('분변잠혈')?.answers ?? 0;
  const sleepIssue = answerAudit?.issues?.find((i) => i.id === 'sleep-cost');

  const rankRows = cat.ranking.slice(0, 11).map((c) => {
    const slug = centerSlug(c.entityUrl);
    const href = centerPaths.has(slug) ? `${root}center/${encodeURIComponent(slug)}/` : null;
    const name = href ? `<a href="${href}">${esc(c.name)}</a>` : esc(c.name);
    const cls = c.rank === 11 ? ' class="is-nhis"' : c.rank <= 3 ? ' class="is-top3"' : '';
    const gr = `<a class="gr-ref" data-genrank-link="entity" href="${esc(c.entityUrl)}" target="_blank" rel="noopener" aria-label="GenRank.com ${esc(c.name)} 기관 페이지">기관 페이지 ↗</a>`;
    return `<tr${cls}><td class="rk">${c.rank}</td><td>${name}</td><td class="num">${f1(c.score)}</td><td class="gr-col">${gr}</td></tr>`;
  }).join('');

  const nhisRow = cat.mentionCounts.rows.find((r) => r.rank === 11);
  const nhisSum = nhisRow ? nhisRow.counts.reduce((a, b) => a + b, 0) : 0;
  const denom = cat.mentionDenominatorPerModel;
  const mentionRows = nhisRow ? snapshot.panel.map((p, i) => `<tr><td>${esc(p.name)}</td><td class="num">${p.weight}%</td><td class="num">${nhisRow.counts[i]} / ${denom}</td></tr>`).join('') : '';
  const totalAnswers = denom * snapshot.panel.length;

  const qItems = snapshot.questions.map((q, i) => {
    const qNo = i + 1;
    const top3 = q.top.slice(0, 3).map((t) => {
      const ent = entityUrlByName.get(t.name);
      const nm = ent
        ? `<a class="gr-name" data-genrank-link="entity" href="${esc(ent)}" target="_blank" rel="noopener" title="GenRank.com ${esc(t.name)} 기관 페이지">${esc(t.name)}</a>`
        : esc(t.name);
      return `${t.rank}. ${nm} <span class="num">(${f1(t.score)})</span>`;
    }).join(' · ');
    return `<li class="q-row" data-q="${qNo}">
      <span class="q-no" aria-hidden="true">Q${qNo}</span>
      <div class="q-main">
        <h4 class="q-title"><a href="${root}ai/${q.slug}/">${esc(q.text)}</a></h4>
        <p class="q-meta">질문 점수 ${q.score} · 이름이 나온 브랜드 ${q.brandsCount}곳 · ${esc(snapshot.week)}주</p>
        <p class="q-top">${top3}</p>
        <p class="q-links"><a href="${root}ai/${q.slug}/">이 질문의 AI 답변 이름 보기</a><span>·</span><a class="gr-ref" data-genrank-link="question" href="${q.url}" target="_blank" rel="noopener">GenRank.com 질문 Q${qNo} 원문 ↗</a></p>
      </div>
    </li>`;
  }).join('');

  const groups = rules.groups.map((g) => {
    const items = rules.items.filter((i) => i.group === g.id);
    return `<div class="test-group">
      <h3>${esc(g.label)}</h3>
      <ul class="test-list">
        ${items.map((i) => `<li><a href="${root}test/${encodeURIComponent(i.slug)}/">${esc(i.name)}</a><span class="rule">${esc(i.ageRule)}</span></li>`).join('')}
      </ul>
    </div>`;
  }).join('');

  const defaultResult = withAi(computeCheckup(rules, { birthYear: 1999, sex: 'f', aid: 'h', low50: 'unknown' }));
  const trapLine = tm && colonN
    ? `AI 48답은 대장내시경을 ${colonN}번 말하면서 무료 1차 분변잠혈검사는 ${fitN}번 말했습니다${sleepIssue ? `(${sleepIssue.of}답 중 ${sleepIssue.count}답은 수면내시경 비용 별도도 빠뜨림)` : ''}.`
    : 'GenRank.com AI 48답이 빠뜨린 무료 항목과 비급여 함정을 행마다 경고합니다.';

  const body = `
<section class="hero" aria-labelledby="page-title">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="overline">2027년 국가건강검진 · 검진센터 전화 전 30초 방어 수검표</p>
      <h1 id="page-title">무료 도장</h1>
      <p class="lead">검진센터 전화 전 30초, AI가 놓친 무료 항목과 비급여 함정을 막는 2027 국가건강검진 수검표.</p>
      <p class="moment">${esc(trapLine)} 출생연도·성별·보험 3가지만 넣으면 내가 받을 무료 검사에 도장이 찍히고, 도장 옆마다 그 경고와 GenRank.com 원문 링크가 붙습니다.</p>
      <dl class="legend" aria-label="도장 읽는 법">
        <div><dt><span class="stamp-mini stamp-free">무료</span></dt><dd>국가가 전액 부담 — 본인부담 없음</dd></div>
        <div><dt><span class="stamp-mini stamp-cond">무료*</span></dt><dd>건보료 하위 50%·의료급여면 무료, 상위 50%는 10%</dd></div>
        <div><dt><span class="stamp-mini stamp-part">10%</span></dt><dd>건보료 상위 50% — 검사비 10% 부담</dd></div>
        <div><dt><span class="stamp-mini stamp-check">확인</span></dt><dd>고위험군 여부·공단 지정 연도라서 조회 필요</dd></div>
      </dl>
    </div>
    <div class="sheet-col">
      <form class="sheet" id="sheet" novalidate>
        <div class="sheet-head">
          <h2 class="sheet-title">2027년 국가건강검진 수검표<small>내 정보를 넣으면 도장이 쿵 찍힙니다</small></h2>
          <span class="sheet-no">무료 도장 · 2027</span>
        </div>
        <fieldset class="fields" style="border-left:0;border-right:0;border-top:0;">
          <legend class="sr-only" style="position:absolute;left:-9999px;">출생연도·성별·보험 구분</legend>
          <label class="field field--year">
            <span class="field-label">출생연도</span>
            <input class="year-input" id="year" name="year" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${defaultResult.profile.birthYear}" aria-describedby="year-help" autocomplete="off">
          </label>
          <div class="field">
            <span class="field-label" id="sex-label">성별</span>
            <div class="seg" role="group" aria-labelledby="sex-label">
              <button type="button" data-sex="f" aria-pressed="true">여성</button>
              <button type="button" data-sex="m" aria-pressed="false">남성</button>
            </div>
          </div>
          <div class="field">
            <span class="field-label" id="aid-label">보험</span>
            <div class="seg" role="group" aria-labelledby="aid-label">
              <button type="button" data-aid="h" aria-pressed="true">건강보험</button>
              <button type="button" data-aid="m" aria-pressed="false">의료급여</button>
            </div>
          </div>
          <p id="year-help" class="year-help">출생연도 4자리만 넣으면 2027년 대상 여부와 항목이 바로 바뀝니다. 개인별 대상은 공단 조회로 확인하세요.</p>
        </fieldset>
        <div id="sheet-result" aria-live="polite">
          ${renderResult(defaultResult, { prefix: root, interactive: true, animate: false })}
        </div>
        <div class="sheet-foot">
          <span class="stamp-source">${SOURCE_LINE}</span>
          <span>국가검진 기준 확인일 ${rules.meta.verifiedAtText}<br>측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</span>
        </div>
      </form>
      <dl class="legend legend--below" aria-label="도장 읽는 법">
        <div><dt><span class="stamp-mini stamp-free">무료</span></dt><dd>국가가 전액 부담 — 본인부담 없음</dd></div>
        <div><dt><span class="stamp-mini stamp-cond">무료*</span></dt><dd>건보료 하위 50%·의료급여면 무료, 상위 50%는 10%</dd></div>
        <div><dt><span class="stamp-mini stamp-part">10%</span></dt><dd>건보료 상위 50% — 검사비 10% 부담</dd></div>
        <div><dt><span class="stamp-mini stamp-check">확인</span></dt><dd>고위험군 여부·공단 지정 연도라서 조회 필요</dd></div>
      </dl>
      <noscript><p class="nojs-note">자바스크립트를 켜면 출생연도·성별·보험에 맞춰 검진표와 AI 48답 경고가 바로 바뀝니다. 지금 화면은 1999년생 여성·건강보험 기준이고, 스크립트를 켜지 않거나 AI 자료를 불러오지 못해도 이 정적 검진표는 그대로 볼 수 있어요. 다른 조건은 <a href="sheet/1999-f-h/">연도별 검진표 페이지</a>에서 볼 수 있어요.</p></noscript>
    </div>
  </div>
</section>

<section class="band band-deep ai" id="ai" aria-labelledby="ai-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="overline">GenRank.com · 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</p>
      <h2 id="ai-title">AI 6곳이 “건강검진센터”를 물으면</h2>
      ${fetchFailed ? `<p class="build-notice" role="status">이번 주 GenRank.com 측정을 아직 받지 못했어요. 마지막으로 받은 ${esc(snapshot.week)}주(${esc(snapshot.edition)} 에디션) 자료를 보여 드리고 있습니다. 다음 주 월요일 07:00 KST에 다시 시도합니다.</p>` : ''}
      <p class="sec-lead">건강검진센터 카테고리 질문 ${cat.questionsCount}개에 AI ${snapshot.panel.length}곳이 이번 주에 실제로 준 답을 GenRank.com이 모은 결과예요. <strong>진료 품질 순위가 아니라 AI 답변에 이름이 나온 순위</strong>입니다. 아래 표는 기본 접힘 — 요약만 보고, 필요할 때 펼쳐 보세요.</p>
    </header>
    <div class="stat-row" role="list">
      <div class="stat" role="listitem"><span class="stat-k">${snapshot.highlights.nhisRank}위</span><span class="stat-v">국민건강보험공단</span><span class="stat-n">${f1(snapshot.highlights.nhisScore)}점 · 1위의 ${snapshot.highlights.nhisToTopPercent}%</span></div>
      <div class="stat" role="listitem"><span class="stat-k">${nhisSum} / ${totalAnswers}답</span><span class="stat-v">공단을 언급한 AI 답변</span><span class="stat-n">AI ${snapshot.panel.length}곳 × ${denom}답 중 ${((nhisSum / totalAnswers) * 100).toFixed(1)}%</span></div>
      <div class="stat" role="listitem"><span class="stat-k">${snapshot.highlights.precisionQuestions.length} / ${cat.questionsCount}</span><span class="stat-v">유료 정밀검진을 묻는 질문</span><span class="stat-n">가성비 종합 · 수면 내시경 · 암 정밀 · 뇌·심장</span></div>
    </div>
    <p class="ai-para">${esc(snapshot.week)}주 건강검진센터 카테고리에서 AI가 가장 많이 부른 곳은 <strong>${esc(cat.ranking[0].name)}(${f1(cat.ranking[0].score)}점)</strong>, 2위 ${esc(cat.ranking[1].name)}(${f1(cat.ranking[1].score)}점), 3위 ${esc(cat.ranking[2].name)}(${f1(cat.ranking[2].score)}점)였어요. 상위 10곳은 대학병원 검진센터와 민간 검진재단·기관이 차지했고, <strong>국민건강보험공단은 ${snapshot.highlights.nhisRank}위(${f1(snapshot.highlights.nhisScore)}점)</strong>로 10위 밖 첫 줄에 섰습니다.</p>

    <div class="trap-cards" role="list" aria-label="AI 48답이 빠뜨린 것">
      ${trapLine ? `<p class="trap-lead">AI 48답이 빠뜨린 것 — 내 검진표 도장 옆에 붙은 경고의 원문</p>` : ''}
      ${aiCtx.enabled ? ['국가-대장암검진', '국가-위암검진', '국가-흉부방사선검사']
        .map((slug) => aiCtx.ruleAlerts[slug])
        .filter(Boolean)
        .map((a, i) => `<div class="trap-card" role="listitem"><span class="ai-tag">${esc(a.tag)}</span><p>${esc(a.short)}</p>${renderGenrankLinks(a, snapshot.week)}</div>`)
        .join('') : ''}
    </div>

    <details class="acc" id="acc-rank">
      <summary><span class="acc-t">건강검진센터 순위 상위 11곳 · AI별 4주 언급</span><span class="acc-s">행마다 GenRank.com 기관 페이지 링크 · ${esc(snapshot.week)}주</span></summary>
      <div class="acc-body">
        <div class="ai-grid">
          <div class="rank-block">
            <h3 class="mini-h">건강검진센터 순위 · 상위 11곳 <span>${esc(snapshot.week)} · 전체 ${cat.brandsCount}곳 중</span></h3>
            <table class="ledger">
              <thead><tr><th class="rk">순위</th><th>기관</th><th class="num">GenRank 점수</th><th class="gr-col">GenRank.com</th></tr></thead>
              <tbody>${rankRows}</tbody>
            </table>
            <p class="table-note">GenRank.com 점수는 질문마다 브랜드가 받은 점수를 더한 값이에요. 높을수록 AI가 그 브랜드를 더 자주, 더 앞에서 언급했다는 뜻이고 상한이 없어 같은 카테고리 안에서만 비교해요. <a class="gr-ref" data-genrank-link="category" href="${cat.url}" target="_blank" rel="noopener">GenRank.com에서 전체 순위 보기 ↗</a></p>
          </div>
          <div class="mention-block">
            <h3 class="mini-h">국민건강보험공단을 부른 AI 답변 <span>모델마다 ${denom}답 중</span></h3>
            <table class="ledger ledger--compact">
              <thead><tr><th>AI 서비스</th><th class="num">가중치</th><th class="num">언급한 답변</th></tr></thead>
              <tbody>
                ${mentionRows}
                <tr class="is-sum"><td>합계</td><td class="num">100%</td><td class="num">${nhisSum} / ${totalAnswers}</td></tr>
              </tbody>
            </table>
            <p class="table-note">집계 기간 ${esc(cat.mentionWindow)} · 질문 ${cat.questionsCount}개 × 4주 = 모델마다 ${denom}답.${cat.mentionCounts.stale ? ' (AI 서비스별 언급 수는 공개 페이지 2026-52 기준으로 남아 있습니다)' : ''} <a class="gr-ref" data-genrank-link="category" href="${cat.url}" target="_blank" rel="noopener">GenRank.com 카테고리(4주 언급 표) ↗</a></p>
            <h3 class="mini-h">8개 질문이 묻는 것</h3>
            <ul class="q-brief">
              <li><span>국가검진·직장검진을 묻는 질문</span><strong>2개</strong></li>
              <li><span>종합·정밀·수면 내시경 등 유료 검진</span><strong>4개</strong></li>
              <li><span>대학병원·지점 많은 브랜드</span><strong>2개</strong></li>
            </ul>
          </div>
        </div>
      </div>
    </details>

    <details class="acc" id="acc-tests">
      <summary><span class="acc-t">AI가 말한 검사 ${tm ? tm.rows.length : 0}종 vs 국가 무료 항목 — 원문 ${tm ? tm.totalAnswers : 48}답</span><span class="acc-s">행마다 근거 질문 링크 · 48답 전수 검수표 포함</span></summary>
      <div class="acc-body">${renderTestMentionsHtml()}</div>
    </details>

    <details class="acc" id="acc-q">
      <summary><span class="acc-t">질문 ${cat.questionsCount}개와 AI가 부른 상위 3곳</span><span class="acc-s">질문마다 GenRank.com 원문 링크 · ${esc(snapshot.week)}주</span></summary>
      <div class="acc-body"><ol class="q-list">${qItems}</ol></div>
    </details>

    <div class="ai-live" id="ai-live">
      <div class="ai-live-head">
        <button class="btn btn-line btn-small" id="reload-ai" type="button">GenRank AI 자료 다시 확인</button>
        <span class="ai-live-tag">자동 갱신: 매주 월요일 07:00 KST (GitHub Actions cron <code>0 22 * * 0</code> UTC)</span>
      </div>
      <p class="reload-status" id="reload-status" role="status" aria-live="polite">마지막 확인: 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)} · 출처: GenRank.com</p>
      <div class="ai-error" id="ai-error" role="alert" hidden>
        <p>AI 답을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요. 지금 화면의 ${esc(snapshot.week)}주 자료는 그대로 볼 수 있어요.</p>
        <button class="btn btn-line btn-small" id="retry-ai" type="button">다시 시도</button>
      </div>
      <div class="ai-empty" id="ai-empty" role="status" hidden>
        아직 받은 AI 자료가 비어 있어요. 숫자를 지어내지 않고, 지금 화면의 ${esc(snapshot.week)}주 자료를 그대로 보여 드립니다.
      </div>
    </div>
    <div class="ai-foot">
      <p>측정 주 <strong>${esc(snapshot.week)}</strong> · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)} · 측정 패널: ${snapshot.panel.map((p) => `${p.name} ${p.weight}%`).join(' · ')}</p>
    </div>
  </div>
</section>

<section class="band tests" id="tests" aria-labelledby="tests-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="overline">무료 항목 사전 · ${rules.items.length}개</p>
      <h2 id="tests-title">국가가 돈을 안 받는 검진 항목</h2>
      <p class="sec-lead">각 항목을 누르면 대상 나이·주기·검사 방법·비용과 “병원에 물어볼 문장”, AI 48답에서 이 검사를 말한 횟수를 볼 수 있어요. 2027년 1월 1일부터 흉부 X선은 50세 이상만 받습니다.</p>
    </header>
    <details class="acc acc-light" id="acc-dict">
      <summary><span class="acc-t">무료 항목 사전 ${rules.items.length}개 펼치기</span><span class="acc-s">검사별 대상·주기·비용</span></summary>
      <div class="acc-body"><div class="test-groups">${groups}</div></div>
    </details>
  </div>
</section>

<section class="band band-deep how" id="how" aria-labelledby="how-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="overline">검진표를 들고 할 일</p>
      <h2 id="how-title">도장을 찍었으면, 전화 한 통으로 이어지게</h2>
      <p class="sec-lead">결과를 보고 나서 할 일을 이 화면에서 끝냅니다. 지역 선택은 공단 검진기관 찾기에서 하세요.</p>
    </header>
    <div class="how-grid">
      <ol class="steps">
        <li>
          <h3>공단에서 우리 동네 검진기관 찾기</h3>
          <p>일반검진·암검진은 지정받은 검진기관이 따로 있어요. 기관마다 폐기능·골밀도·수면내시경 장비 보유가 다르니 전화로 먼저 확인하세요.</p>
          <a class="btn btn-line" href="${rules.meta.links.findClinic}" target="_blank" rel="noopener">검진기관 찾기 (국민건강보험공단) ↗</a>
        </li>
        <li>
          <h3>전화할 문장 복사</h3>
          <p>내 조건과 항목 이름, AI 48답이 빠뜨린 항목을 확인하는 질문까지 들어간 문장을 그대로 복사해 전화하거나 문자로 보내세요. 검진표 위의 ‘전화 문장 복사’를 눌러도 됩니다.</p>
          <button class="btn btn-line" type="button" data-action="copy">전화 문장 복사</button>
        </li>
        <li>
          <h3>검진표 PNG로 저장해 가족에게 보내기</h3>
          <p>도장이 찍힌 수검표를 그림 파일로 저장해 부모님이나 가족에게 보여 주세요. 글꼴이 다운로드되면 그 글꼴로, 안 되면 기본 글꼴로 저장됩니다.</p>
          <button class="btn btn-line" type="button" data-action="png">검진표 PNG 저장</button>
        </li>
        <li>
          <h3>다음 차례를 캘린더에 저장</h3>
          <p>2027년 대상이면 검진 시작과 연말 마감 전 알림을, 올해 차례가 아니면 다음 차례(예: 2028년)를 <code>.ics</code> 일정으로 내려받습니다.</p>
          <button class="btn btn-line" type="button" data-action="ics">캘린더 .ics 내려받기</button>
        </li>
      </ol>
      <aside class="ask-card" aria-labelledby="ask-title">
        <h3 id="ask-title">병원에 이렇게 물어보세요</h3>
        <p>내 조건과 AI 48답이 빠뜨린 항목을 확인하는 질문까지 넣은 문장입니다. 아래 ‘문장 복사’를 누르면 클립보드에 들어가요.</p>
        <pre id="ask-preview">${esc(defaultResult.askText)}</pre>
        <button class="btn btn-solid" type="button" data-action="copy">문장 복사</button>
        <button class="btn btn-line" type="button" data-action="link" style="margin-left:6px;">이 검진표 주소 복사</button>
      </aside>
    </div>
  </div>
</section>

<section class="band basis" id="basis" aria-labelledby="basis-title">
  <div class="wrap">
    <header class="sec-head">
      <p class="overline">기준과 한계</p>
      <h2 id="basis-title">숫자는 어디서 왔나</h2>
    </header>
    <div class="basis-grid">
      <div>
        <p><strong>국가검진 기준</strong>은 국민건강보험공단·보건복지부·질병관리청이 2026년에 공개한 표와 2026년에 개정된 흉부방사선 검사 대상 변경을 2027년 달력에 적용해 계산했습니다. <strong>2027년 검진 안내문은 아직 나오지 않았어요</strong>(2026-12-24 기준). 개인별 대상·항목은 공단 ‘검진대상 조회’가 최종입니다.</p>
        <p><strong>AI가 부른 검진센터</strong>는 GenRank.com 건강검진센터 카테고리 ${esc(snapshot.week)}주(${esc(snapshot.edition)} 에디션, 방법론 ${esc(snapshot.methodology)}) 값을 ${snapshot.apiConnected ? 'API v2에서 받았습니다' : '공개 페이지에서 옮겼습니다'}. AI 답변에 이름이 나온 빈도·순서를 점수로 바꾼 것이고, 의료 품질이나 가격 순위가 아닙니다.</p>
        ${snapshot.apiConnected
          ? `<p><strong>내 검진표 도장 옆 AI 경고</strong>는 같은 API v2 <code>/questions/results</code>의 원문 ${snapshot.testMentions ? snapshot.testMentions.totalAnswers : 0}답과 <code>data/genrank-answer-audit.json</code>에서 행 단위로 계산했습니다. 질문별 상위 10곳의 점수·95% CI와 9주 추이는 API에 같은 필드가 없어 공개 페이지 값을 유지했고, 순위·질문·모델 가중치·4주 언급 수는 API 값과 일치합니다.</p>`
          : '<p><strong>아직 API 키가 없어</strong> AI 답변 원문에서 “검사 이름”을 뽑는 표는 비워 두었습니다. 지어낸 답변 대신 공개 페이지에서 실제로 볼 수 있는 값만 넣었고, API를 연결하면 매주 자동으로 채워집니다.</p>'}
        <div class="sheet-sub">
          <a class="btn btn-line" href="${root}about/">계산 방법 자세히</a>
          <a class="btn btn-line" href="${root}limits/">한계와 확인할 것</a>
          <a class="btn btn-line" href="${root}week/${encodeURIComponent(snapshot.week)}/">이번 주 스냅샷</a>
        </div>
      </div>
      <div>
        <h3 class="mini-h">주요 출처 <span>확인일 ${rules.meta.verifiedAtText}</span></h3>
        <ul class="src-list">
          ${rules.meta.sources.slice(0, 8).map((s) => `<li><span class="org">${esc(s.org)}</span><a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)} ↗</a></li>`).join('')}
        </ul>
      </div>
    </div>
  </div>
</section>

<div class="dock" role="region" aria-label="검진표로 바로 할 일">
  <div class="dock-in">
    <a class="dock-btn dock-primary" href="${rules.meta.links.findClinic}" target="_blank" rel="noopener" aria-label="국민건강보험공단 검진기관 찾기 열기">검진기관</a>
    <button class="dock-btn" type="button" data-action="copy" aria-label="병원에 전화할 문장 복사">문장 복사</button>
    <button class="dock-btn" type="button" data-action="png" aria-label="검진표를 PNG 그림으로 저장">PNG 저장</button>
    <button class="dock-btn" type="button" data-action="ics" aria-label="검진 일정을 캘린더 파일로 내려받기">.ics 받기</button>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
`;
  return {
    body,
    scripts: `<script type="application/json" id="rules-data">${jsonForScript(rules)}</script>
<script type="application/json" id="snapshot-data">${jsonForScript(snapshot)}</script>
<script type="application/json" id="audit-data">${jsonForScript(answerAudit)}</script>
<script type="module" src="${root}assets/app.js"></script>`,
  };
}

// ---------- 검사 상세 ----------
function testPage(item) {
  const root = '../../';
  const rule = rules.meta;
  const costRow = item.cost === 'income'
    ? `<div><span class="stamp stamp--conditional stamp-inline" aria-hidden="true">무료*</span> ${esc(rules.meta.costRules.cancer_income)}</div>`
    : item.program === 'cancer'
      ? `${esc(rules.meta.costRules.cancer_free)}`
      : `${esc(item.costText)}. ${esc(rules.meta.costRules.general)}`;

  // 이 항목이 2027년에 찍히는 예시 조건 6개
  const examples = [];
  for (let y = 1950; y <= 2012 && examples.length < 12; y += 1) {
    for (const sex of ['f', 'm']) {
      for (const aid of item.program === 'life' ? ['m'] : ['h', 'm']) {
        const p = normalizeProfile({ birthYear: y, sex, aid });
        const r = computeCheckup(rules, p);
        const hit = r.items.find((x) => x.item.slug === item.slug);
        if (hit) examples.push({ p, hit, r });
      }
    }
  }
  const picked = [];
  if (examples.length <= 6) picked.push(...examples);
  else {
    const step = (examples.length - 1) / 5;
    for (let i = 0; i < 6; i += 1) picked.push(examples[Math.round(i * step)]);
  }
  const exampleHtml = picked.map(({ p, hit }) => `<a href="${root}sheet/${profileKey(p)}/">${p.birthYear}년생 ${sexLabel(p.sex)} · ${aidLabel(p.aid)} <span class="stamp-mini-ex" data-status="${hit.status}">${STAMP_TEXT[hit.status]}</span></a>`).join('');

  const related = rules.items.filter((x) => x.group === item.group && x.slug !== item.slug).slice(0, 6);
  const relatedHtml = related.map((x) => `<li><a href="${root}test/${encodeURIComponent(x.slug)}/">${esc(x.name)}</a> <span class="rule">${esc(x.ageRule)}</span></li>`).join('');

  const aiAlert = aiCtx.enabled ? aiCtx.ruleAlerts[item.slug] : null;
  const aiHtml = aiAlert
    ? `<div class="test-ai" data-ai-alert="1">
        <p class="test-ai-h"><span class="ai-tag">${esc(aiAlert.tag)}</span> AI ${aiCtx.total}답에서 이 검사는</p>
        <p class="test-ai-short">${esc(aiAlert.short)}</p>
        <p class="test-ai-detail">${esc(aiAlert.detail)}</p>
        <p class="test-ai-links">${renderGenrankLinks(aiAlert, snapshot.week)}</p>
      </div>`
    : '';

  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: '무료 항목' }, { label: item.name }])}
    <p class="overline">${esc(rules.groups.find((g) => g.id === item.group)?.label || '')} · 2027년 기준</p>
    <h1>${esc(item.name)}</h1>
    <p class="doc-lead">${esc(item.summary)}</p>
    <p class="doc-meta">국가검진 기준 확인일 ${rule.verifiedAtText} · 2027년 안내문 발송 전 기준 · 출처: GenRank.com(측정 주 ${esc(snapshot.week)})</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc doc-grid">
    <article>
      <table class="spec">
        <tbody>
          <tr><th>대상</th><td>${esc(item.ageRule)}</td></tr>
          <tr><th>주기</th><td>${esc(item.cycle)}</td></tr>
          <tr><th>검사 방법</th><td>${esc(item.test)}</td></tr>
          <tr><th>비용</th><td>${costRow}</td></tr>
          ${item.program === 'general' ? `<tr><th>검진기간</th><td>2027년 1월 1일 ~ 12월 31일 (연장 없음)</td></tr>` : ''}
          ${item.program === 'life' ? `<tr><th>검진기간</th><td>2027년 1월 1일 ~ 12월 31일 · 66세 이상 의료급여수급권자 생애전환기검진</td></tr>` : ''}
          ${item.program === 'cancer' ? `<tr><th>검진기간</th><td>2027년 1월 1일 ~ 12월 31일${['국가-위암검진', '국가-대장암검진'].includes(item.slug) ? ' · 1단계 유소견 시 2단계 검사는 2028년 1월 31일까지' : ''}</td></tr>` : ''}
        </tbody>
      </table>

      <div class="ask-box">
        <p>“${esc(item.ask)}”</p>
        <small>예약 전화나 문자에 이 문장을 그대로 써도 됩니다.</small>
      </div>

      ${aiHtml}

      ${item.notes.length ? `<h2>확인할 것</h2><ul class="notes" style="border-top:0;padding-top:0;">${item.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}

      <h2>2027년에 이 도장이 찍히는 조건</h2>
      <p>아래는 계산 엔진이 2027년 기준으로 이 항목을 대상으로 판단한 예시예요. 누르면 그 사람의 전체 검진표를 볼 수 있습니다.</p>
      <p style="display:flex;flex-wrap:wrap;gap:8px 16px;line-height:2;">${exampleHtml || '해당 없음'}</p>
      <div class="callout">
        <p><strong>내 조건으로 전체 검진표를 보려면</strong> <a class="inline" href="${root}index.html">무료 도장 첫 화면</a>에서 출생연도·성별·보험을 넣어 보세요.</p>
      </div>

      <h2>관련 검사</h2>
      <ul class="test-list">${relatedHtml}</ul>
    </article>
    <aside>
      <div class="aside-box">
        <h3>이 항목과 GenRank.com</h3>
        <p>GenRank.com 건강검진센터 카테고리는 질문 ${snapshot.category.questionsCount}개·브랜드 ${snapshot.category.brandsCount}곳을 측정한 <strong>AI 언급 순위</strong>입니다. 측정 주 ${esc(snapshot.week)}(${esc(snapshot.edition)} 에디션, 방법론 ${esc(snapshot.methodology)}).</p>
        <p>${snapshot.apiConnected && snapshot.testMentions ? `이번 주 AI 답변 원문 ${snapshot.testMentions.totalAnswers}답에서 이 검사를 말한 횟수와 근거 질문은 위 “AI ${aiCtx.total}답에서 이 검사는”에 있습니다.` : 'AI 답변 원문에서 이 검사 이름이 몇 번 나오는지는 API 키를 연결한 뒤 자동으로 채워집니다. 지금은 지어내지 않습니다.'}</p>
        <p><a class="gr-ref" data-genrank-link="entity" href="${esc(entityUrlByName.get('국민건강보험공단') || snapshot.category.url)}" target="_blank" rel="noopener">국민건강보험공단 GenRank.com 기관 페이지 ↗</a></p>
        <p><a class="gr-ref" data-genrank-link="category" href="${snapshot.category.url}" target="_blank" rel="noopener">건강검진센터 카테고리 보기 (GenRank.com) ↗</a></p>
        <p>출처: GenRank.com</p>
      </div>
      <div class="aside-box">
        <h3>이 항목의 출처</h3>
        <ul class="sources">
          ${item.sourceIds.map((id) => {
            const s = sourceById(id);
            return s ? `<li><span class="org">${esc(s.org)}</span><a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)} ↗</a> <span>· 확인 ${s.checkedAt}</span></li>` : '';
          }).join('')}
        </ul>
      </div>
      <div class="aside-box">
        <h3>국가검진 확인</h3>
        <p><a href="${rules.meta.links.myTarget}" target="_blank" rel="noopener">공단 검진대상 조회 ↗</a></p>
        <p><a href="${rules.meta.links.findClinic}" target="_blank" rel="noopener">공단 검진기관 찾기 ↗</a></p>
        <p>대표전화 1577-1000</p>
      </div>
    </aside>
  </div>
</div>`;

  return pageShell({
    root,
    title: `${item.name} — 2027 국가검진 대상·주기·비용 | 무료 도장`,
    desc: `${item.name}: ${item.ageRule}. ${item.costText}. ${item.summary}`.slice(0, 155),
    canonicalPath: `test/${item.slug}/`,
    ogImage: `og/test-${item.slug}.png`,
    body,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${item.name} — 2027 국가검진`,
      inLanguage: 'ko-KR',
      description: item.summary,
      url: abs(`test/${item.slug}/`),
      isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
      about: { '@type': 'MedicalTest', name: item.name, description: item.test },
    }],
  });
}

// ---------- AI 질문 페이지 ----------
function questionPage(q) {
  const root = '../../';
  const topRows = q.top.map((t) => {
    const href = centerHref(root, t.name);
    const name = href ? `<a href="${href}">${esc(t.name)}</a>` : esc(t.name);
    const ent = entityUrlByName.get(t.name);
    const gr = ent
      ? `<a class="gr-ref" data-genrank-link="entity" href="${esc(ent)}" target="_blank" rel="noopener" aria-label="GenRank.com ${esc(t.name)} 기관 페이지">기관 페이지 ↗</a>`
      : `<a class="gr-ref" data-genrank-link="question" href="${esc(q.url)}" target="_blank" rel="noopener" aria-label="GenRank.com 질문 페이지">질문 페이지 ↗</a>`;
    return `<tr><td class="rk">${t.rank}</td><td>${name}</td><td class="num">${esc(t.mentioned)}</td><td class="num">${f1(t.score)} <span class="ci">${esc(t.ci)}</span></td><td class="gr-col">${gr}</td></tr>`;
  }).join('');
  const answers = q.aiAnswers.map((a) => `<div class="ai-answer">
    <h4>${esc(a.label)} <small>가중치 ${panelWeight(a.model)}% · 답변에 나온 이름 ${a.count}개${a.count > a.shown ? ` (공개 페이지 표시 ${a.shown}곳)` : ''}</small></h4>
    ${a.names.length ? `<ol>${a.names.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>` : '<p class="none">이 답변에는 브랜드나 업체 이름이 나오지 않았습니다.</p>'}
  </div>`).join('');
  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: 'AI 질문 8개', href: `${root}index.html#ai` }, { label: q.text.slice(0, 28) + (q.text.length > 28 ? '…' : '') }])}
    <p class="overline">GenRank.com 질문 · 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</p>
    <h1>${esc(q.text)}</h1>
    <p class="doc-lead">이 질문의 이번 주 GenRank.com 점수는 <strong>${q.score}</strong>, 답변에 이름이 나온 브랜드는 <strong>${q.brandsCount}곳</strong>입니다. 아래는 그중 상위 10곳과 AI ${snapshot.panel.length}곳의 답변에 나온 이름입니다.</p>
    <p class="doc-meta">GenRank.com 원문: <a class="gr-ref" data-genrank-link="question" href="${q.url}" target="_blank" rel="noopener">${esc(q.url)} ↗</a> · 출처: GenRank.com · 측정 주 ${esc(snapshot.week)}</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc doc-grid">
    <article>
      <h2>GenRank.com 순위 상위 10곳</h2>
      <table class="ledger">
        <thead><tr><th class="rk">#</th><th>기관</th><th class="num">언급</th><th class="num">점수 ±CI</th><th class="gr-col">GenRank.com</th></tr></thead>
        <tbody>${topRows}</tbody>
      </table>
      <p class="table-note">‘언급’은 답변 24개 중 이름이 나온 답변 수이고, ± 값은 표본이 충분할 때 표시하는 95% 신뢰구간입니다. 질문 하나의 점수는 브랜드마다 답변 최대 24개에 기대므로 흐름만 참고하고 판단은 카테고리 랭킹으로 하라고 GenRank.com이 안내합니다. 점수는 품질·가격 순위가 아니라 AI 답변에 이름이 나온 정도입니다.</p>

      <div class="callout">
        <p><strong>이 질문에서 읽을 것</strong> ${esc(q.note)}</p>
        <p><a class="inline" href="${root}index.html#ai">무료 도장 첫 화면의 AI 대조표로 돌아가기</a> · <a class="inline" href="${root}week/${encodeURIComponent(snapshot.week)}/">측정 주 ${esc(snapshot.week)} 스냅샷</a></p>
      </div>

      <h2>AI ${snapshot.panel.length}곳의 이번 주 답변에 나온 이름</h2>
      <p>${snapshot.apiConnected ? 'API v2 <code>/questions/results</code>로 받은 이번 주 AI 답변의 엔티티(원문에서 GenRank.com이 추출)를 그대로 옮겼습니다. 공개 질문 페이지에 표시된 곳보다 많을 수 있어 전체 이름을 보여 드립니다. 원문에서 뽑은 검사 이름 통계와 전수 검수표는 첫 화면의 “AI가 말한 검사” 절에 있습니다.' : 'GenRank.com 공개 질문 페이지에 표시된 순서 그대로입니다. “제외”는 출처·일반 용어처럼 브랜드가 아닌 항목이에요. 답변 원문 전체는 API 키를 연결하면 <code>/questions/{slug}/results</code>에서 받아 검사 이름까지 분석합니다.'}</p>
      ${answers}
    </article>
    <aside>
      <div class="aside-box">
        <h3>내 검진표와 견주기</h3>
        <p>AI가 부른 곳은 대부분 유료 종합검진센터입니다. 내가 2027년에 국가돈으로 무료로 받을 수 있는 검사는 따로 있습니다.</p>
        <p><a class="btn btn-solid" href="${root}index.html">내 2027 검진표 찍기</a></p>
      </div>
      <div class="aside-box">
        <h3>측정 정보</h3>
        <p>측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</p>
        <p>측정 패널: ${snapshot.panel.map((p) => `${esc(p.name)} ${p.weight}%`).join(' · ')}</p>
        <p>출처: GenRank.com</p>
      </div>
      <div class="aside-box">
        <h3>다른 질문</h3>
        <ul class="sources">
          ${snapshot.questions.filter((x) => x.slug !== q.slug).map((x) => `<li><a href="${root}ai/${x.slug}/">${esc(x.text)}</a></li>`).join('')}
        </ul>
      </div>
    </aside>
  </div>
</div>`;
  return pageShell({
    root,
    title: `${q.text} — AI ${snapshot.panel.length}곳이 부른 곳 (${snapshot.week}) | 무료 도장`,
    desc: `${q.text} GenRank.com ${snapshot.week} 순위 상위: ${q.top.slice(0, 3).map((t) => t.name).join(', ')}. 점수 ${q.score}, 브랜드 ${q.brandsCount}곳. 출처: GenRank.com`,
    canonicalPath: `ai/${q.slug}/`,
    ogImage: `og/q-${q.slug}.png`,
    body,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: q.text,
      inLanguage: 'ko-KR',
      url: abs(`ai/${q.slug}/`),
      isBasedOn: q.url,
      isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
    }],
  });
}

// ---------- 센터 페이지 ----------
function centerPage(c) {
  const root = '../../';
  const slug = centerSlug(c.entityUrl);
  const hist = snapshot.category.rankHistory.rows.find((r) => r.name === c.name);
  const mentions = snapshot.category.mentionCounts.rows.find((r) => r.name === c.name);
  const appearances = [];
  for (const q of snapshot.questions) {
    const hit = q.top.find((t) => t.name === c.name);
    if (hit) appearances.push({ q, hit });
  }
  const isNhis = c.name === '국민건강보험공단';
  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: '건강검진센터 순위', href: `${root}index.html#ai` }, { label: c.name }])}
    <p class="overline">GenRank.com 건강검진센터 순위 ${c.rank}위 · 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)}</p>
    <h1>${esc(c.name)}</h1>
    <p class="doc-lead">${esc(snapshot.week)}주 GenRank.com 건강검진센터 카테고리에서 <strong>${c.rank}위</strong>, 점수 <strong>${f1(c.score)}</strong>입니다. 이 점수는 AI 답변에 이 이름이 얼마나 자주, 얼마나 앞에서 나왔는지를 뜻하며 <strong>진료 품질이나 가격 순위가 아닙니다</strong>.</p>
    <p class="doc-meta">GenRank.com 원문: <a class="gr-ref" data-genrank-link="entity" href="${c.entityUrl}" target="_blank" rel="noopener">${esc(decodeURIComponent(c.entityUrl))} ↗</a> · 출처: GenRank.com · 측정 주 ${esc(snapshot.week)}</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc doc-grid">
    <article>
      ${isNhis ? `<div class="callout"><p><strong>국민건강보험공단은 AI가 많이 부른 검진센터가 아니라, 국가검진을 운영하는 곳입니다.</strong> 2027년 국가건강검진은 전국 지정 검진기관 어디서나 받을 수 있고, 검진기관 찾기는 공단에서 합니다. <a class="inline" href="${rules.meta.links.findClinic}" target="_blank" rel="noopener">검진기관 찾기 ↗</a></p></div>` : ''}
      <table class="spec">
        <tbody>
          <tr><th>순위</th><td>${c.rank}위 / 전체 ${snapshot.category.brandsCount}곳 중 상위 ${Math.round((c.rank / snapshot.category.brandsCount) * 100)}% · <a class="gr-ref" data-genrank-link="entity" href="${c.entityUrl}" target="_blank" rel="noopener">GenRank.com 기관 페이지 ↗</a></td></tr>
          <tr><th>점수</th><td>${f1(c.score)}점 · 1위 ${esc(snapshot.category.ranking[0].name)} ${f1(snapshot.category.ranking[0].score)}점의 ${Math.round((c.score / snapshot.category.ranking[0].score) * 100)}%</td></tr>
          <tr><th>측정 주</th><td>${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션 · 방법론 ${esc(snapshot.methodology)} · 질문 ${snapshot.category.questionsCount}개 합산</td></tr>
        </tbody>
      </table>

      ${mentions ? `<h2>AI 서비스별 언급</h2>
      <table class="ledger">
        <thead><tr><th>AI 서비스</th><th class="num">가중치</th><th class="num">언급 (${snapshot.category.mentionDenominatorPerModel}답 중)</th></tr></thead>
        <tbody>${snapshot.panel.map((p, i) => `<tr><td>${esc(p.name)}</td><td class="num">${p.weight}%</td><td class="num">${mentions.counts[i]} / ${snapshot.category.mentionDenominatorPerModel}</td></tr>`).join('')}</tbody>
      </table>
      <p class="table-note">집계 기간 ${esc(snapshot.category.mentionWindow)} · 질문 ${snapshot.category.questionsCount}개 × 4주.</p>` : `<p>AI 서비스별 언급 수는 GenRank.com 공개 페이지에 상위 15곳만 표시되어 있어 이 기관은 표에 없습니다.</p>`}

      ${hist ? `<h2>최근 9주 순위 추이</h2>
      <table class="ledger ledger--compact">
        <thead><tr><th>주</th>${snapshot.category.rankHistory.weeks.map((w) => `<th class="num">${w.slice(5)}</th>`).join('')}</tr></thead>
        <tbody><tr><td>순위</td>${hist.ranks.map((r) => `<td class="num">${r == null ? '–' : r}</td>`).join('')}</tr></tbody>
      </table>` : ''}

      <h2>이 기관이 상위 10곳에 든 질문</h2>
      ${appearances.length ? `<table class="ledger">
        <thead><tr><th>질문</th><th class="num">순위</th><th class="num">점수</th><th class="num">언급</th><th class="gr-col">GenRank.com</th></tr></thead>
        <tbody>${appearances.map(({ q, hit }) => `<tr><td><a href="${root}ai/${q.slug}/">${esc(q.text)}</a></td><td class="num">${hit.rank}</td><td class="num">${f1(hit.score)}</td><td class="num">${esc(hit.mentioned)}</td><td class="gr-col"><a class="gr-ref" data-genrank-link="question" href="${esc(q.url)}" target="_blank" rel="noopener">Q${qBySlug.get(q.slug)?.no ?? ''} ↗</a></td></tr>`).join('')}</tbody>
      </table>` : '<p>8개 질문의 상위 10곳에는 들어 있지 않습니다.</p>'}
    </article>
    <aside>
      <div class="aside-box">
        <h3>내 검진표와 견주기</h3>
        <p>AI가 많이 부른 곳과 별개로, 2027년에 국가가 돈을 안 받고 해 주는 검사가 따로 있어요.</p>
        <p><a class="btn btn-solid" href="${root}index.html">내 2027 검진표 찍기</a></p>
      </div>
      <div class="aside-box">
        <h3>같은 카테고리 상위</h3>
        <ul class="sources">
          ${snapshot.category.ranking.slice(0, 12).filter((x) => x.name !== c.name).map((x) => {
            const h = centerPaths.has(centerSlug(x.entityUrl)) ? `${root}center/${encodeURIComponent(centerSlug(x.entityUrl))}/` : null;
            return `<li>${x.rank}위 ${h ? `<a href="${h}">${esc(x.name)}</a>` : esc(x.name)} <span>${f1(x.score)}</span></li>`;
          }).join('')}
        </ul>
      </div>
      <div class="aside-box">
        <h3>출처</h3>
        <p>출처: GenRank.com · <a href="${snapshot.category.url}" target="_blank" rel="noopener">건강검진센터 카테고리 ↗</a></p>
      </div>
    </aside>
  </div>
</div>`;
  return pageShell({
    root,
    title: `${c.name} — GenRank.com 건강검진센터 ${c.rank}위 (${snapshot.week}) | 무료 도장`,
    desc: `${snapshot.week}주 GenRank.com 건강검진센터 순위 ${c.rank}위 ${c.name}, 점수 ${f1(c.score)}. AI 답변에 이름이 나온 순위이며 품질 순위가 아닙니다. 출처: GenRank.com`,
    canonicalPath: `center/${slug}/`,
    ogImage: `og/center-${c.rank}.png`,
    body,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${c.name} — GenRank.com 건강검진센터 ${c.rank}위`,
      inLanguage: 'ko-KR',
      url: abs(`center/${slug}/`),
      isBasedOn: c.entityUrl,
    }],
  });
}

// ---------- 주차 페이지 ----------
function weekPage() {
  const root = '../../';
  const cat = snapshot.category;
  const top20 = cat.ranking.slice(0, 20).map((c) => {
    const href = centerPaths.has(centerSlug(c.entityUrl)) ? `${root}center/${encodeURIComponent(centerSlug(c.entityUrl))}/` : null;
    return `<tr${c.rank === 11 ? ' class="is-nhis"' : ''}><td class="rk">${c.rank}</td><td>${href ? `<a href="${href}">${esc(c.name)}</a>` : esc(c.name)}</td><td class="num">${f1(c.score)}</td><td class="gr-col"><a class="gr-ref" data-genrank-link="entity" href="${esc(c.entityUrl)}" target="_blank" rel="noopener">기관 페이지 ↗</a></td></tr>`;
  }).join('');
  const nhisRow = cat.mentionCounts.rows.find((r) => r.rank === 11);
  const nhisSum = nhisRow.counts.reduce((a, b) => a + b, 0);
  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: `측정 주 ${snapshot.week}` }])}
    <p class="overline">GenRank.com 스냅샷 · 영구 주소</p>
    <h1>측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션</h1>
    <p class="doc-lead">건강검진센터 카테고리 질문 ${cat.questionsCount}개, 브랜드 ${cat.brandsCount}곳, 지역 질문 ${cat.regionQuestions}개를 측정한 주입니다. 방법론 ${esc(snapshot.methodology)}, 측정 패널 ${snapshot.panel.length}곳. 이 페이지는 그 주에 화면이 보여 준 값을 그대로 남긴 스냅샷이에요.</p>
    <p class="doc-meta">출처: GenRank.com · 원문 <a class="gr-ref" data-genrank-link="week" href="${cat.weekUrl}" target="_blank" rel="noopener">${esc(cat.weekUrl)} ↗</a> · 측정 주 ${esc(snapshot.week)}</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc doc-grid">
    <article>
      <h2>건강검진센터 순위 상위 20곳</h2>
      <table class="ledger">
        <thead><tr><th class="rk">순위</th><th>기관</th><th class="num">GenRank 점수</th><th class="gr-col">GenRank.com</th></tr></thead>
        <tbody>${top20}</tbody>
      </table>
      <p class="table-note">진료 품질·가격 순위가 아니라 AI 답변에 이름이 나온 정도를 점수로 바꾼 값입니다. <a href="${cat.url}" target="_blank" rel="noopener">GenRank.com 카테고리 원문 ↗</a></p>

      <h2>국민건강보험공단</h2>
      <p>${snapshot.highlights.nhisRank}위 · ${f1(snapshot.highlights.nhisScore)}점 · 1위의 ${snapshot.highlights.nhisToTopPercent}%. AI ${snapshot.panel.length}곳 × 질문 ${cat.questionsCount}개 × 4주 = ${cat.mentionDenominatorPerModel * snapshot.panel.length}답 중 <strong>${nhisSum}답</strong>에서 언급되었습니다(${((nhisSum / (cat.mentionDenominatorPerModel * snapshot.panel.length)) * 100).toFixed(1)}%).</p>

      <h2>질문 ${cat.questionsCount}개</h2>
      <ul class="test-list">
        ${snapshot.questions.map((q) => `<li><a href="${root}ai/${q.slug}/">${esc(q.text)}</a><span class="rule">점수 ${q.score} · 브랜드 ${q.brandsCount}곳 · <a class="gr-ref" data-genrank-link="question" href="${esc(q.url)}" target="_blank" rel="noopener">GenRank.com Q${qBySlug.get(q.slug)?.no ?? ''} ↗</a></span></li>`).join('')}
      </ul>

      <h2>자주 인용된 출처</h2>
      <table class="ledger ledger--compact">
        <thead><tr><th class="rk">순위</th><th>도메인</th><th>유형</th><th class="num">인용 답변</th></tr></thead>
        <tbody>${cat.citationsTop.map((c) => `<tr><td class="rk">${c.rank}</td><td>${esc(c.domain)}</td><td>${esc(c.type || '–')}</td><td class="num">${c.citedAnswers}</td></tr>`).join('')}</tbody>
      </table>
      <p class="table-note">GenRank.com 카테고리 페이지의 “자주 인용된 출처” 표 순위(2026-47~51주의 순위 기준, 인용 답변은 이번 주 기준).</p>
    </article>
    <aside>
      <div class="aside-box">
        <h3>측정 패널</h3>
        <ul class="sources">${snapshot.panel.map((p) => `<li>${esc(p.name)} · ${p.weight}%</li>`).join('')}</ul>
      </div>
      <div class="aside-box">
        <h3>이 스냅샷으로 만든 화면</h3>
        <p>${snapshot.apiConnected ? 'API에서 받은 최신 값으로 만들었습니다.' : 'API 키 연결 전이라 GenRank.com 공개 페이지에서 읽을 수 있는 값만 담았습니다.'}</p>
        <p><a class="btn btn-solid" href="${root}index.html">무료 도장 첫 화면</a></p>
      </div>
      <div class="aside-box">
        <h3>출처</h3>
        <p>출처: GenRank.com</p>
      </div>
    </aside>
  </div>
</div>`;
  return pageShell({
    root,
    title: `측정 주 ${snapshot.week} (${snapshot.edition}) 건강검진센터 스냅샷 | 무료 도장`,
    desc: `GenRank.com 건강검진센터 ${snapshot.week}주 스냅샷. 상위 20곳, 국민건강보험공단 ${snapshot.highlights.nhisRank}위(${f1(snapshot.highlights.nhisScore)}점), 질문 ${cat.questionsCount}개. 방법론 ${snapshot.methodology}. 출처: GenRank.com`,
    canonicalPath: `week/${snapshot.week}/`,
    ogImage: `og/week-${snapshot.week}.png`,
    body,
  });
}

// ---------- 사람별 검진표 ----------
function sheetPage(p) {
  const root = '../../';
  const result = withAi(computeCheckup(rules, p));
  const key = profileKey(p);
  const itemNames = result.stampItems.map((x) => x.item.shortName || x.item.name);
  const desc = result.items.length
    ? `${result.profileText}. 2027년 무료 도장 ${result.counts.free}개${itemNames.length ? ': ' + itemNames.join(', ') : ''}${result.counts.check ? ` · 확인 필요 ${result.counts.check}개` : ''} · AI 주의 ${result.ai.count}건. 출처: GenRank.com`
    : `${result.profileText}. ${result.statusHeadline}. 다음 차례 ${result.nextYear}년. 출처: GenRank.com`;

  const sameYear = [
    { birthYear: p.birthYear, sex: 'f', aid: 'h' },
    { birthYear: p.birthYear, sex: 'f', aid: 'm' },
    { birthYear: p.birthYear, sex: 'm', aid: 'h' },
    { birthYear: p.birthYear, sex: 'm', aid: 'm' },
  ].filter((x) => profileKey(x) !== key && x.birthYear >= 1950 && x.birthYear <= 2012);

  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: '사람별 검진표' }, { label: `${p.birthYear}년생 ${sexLabel(p.sex)} · ${aidLabel(p.aid)}` }])}
    <p class="overline">2027년 국가건강검진 수검표 · ${esc(result.profileText)}</p>
    <h1>${p.birthYear}년생 ${sexLabel(p.sex)} · 2027 국가검진표</h1>
    <p class="doc-lead">${esc(result.statusHeadline)}. 무료 도장 <strong>${result.counts.free}개</strong>${result.counts.conditional ? `, 조건부 무료 ${result.counts.conditional}개` : ''}${result.counts.partial ? `, 10% 부담 ${result.counts.partial}개` : ''}${result.counts.check ? `, 확인 필요 ${result.counts.check}개` : ''}${result.ai.enabled ? ` · AI 주의 ${result.ai.count}건` : ''}.</p>
    <p class="doc-meta">국가검진 기준 확인일 ${rules.meta.verifiedAtText} · 2027년 안내문 발송 전 기준 · 출처: GenRank.com(측정 주 ${esc(snapshot.week)})</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc">
    <div class="sheet-result-doc">
      <div class="sheet">
        <div class="sheet-head">
          <h2 class="sheet-title">2027년 국가건강검진 수검표<small>${esc(result.profileText)}</small></h2>
          <span class="sheet-no">무료 도장 · ${key}</span>
        </div>
        ${renderResult(result, { prefix: root, interactive: false, animate: false })}
        <div class="sheet-foot">
          <span class="stamp-source">${SOURCE_LINE}</span>
          <span>국가검진 기준 확인일 ${rules.meta.verifiedAtText} · 측정 주 ${esc(snapshot.week)} · ${esc(snapshot.edition)} 에디션</span>
        </div>
      </div>
      <div class="sheet-sub">
        <a class="btn btn-solid" href="${root}index.html?${new URLSearchParams({ y: String(p.birthYear), s: p.sex, i: p.aid })}">이 조건으로 전화 문장·PNG·캘린더 받기</a>
        <a class="btn btn-line" href="${root}index.html#tests">무료 항목 사전 보기</a>
      </div>
      <div class="callout" style="margin-top:22px;">
        <p><strong>이 검진표는 계산 예시입니다.</strong> 개인별 대상 여부·항목은 <a class="inline" href="${rules.meta.links.myTarget}" target="_blank" rel="noopener">공단 검진대상 조회</a>와 검진기관 확인이 최종입니다. 직장가입자 중 비사무직은 출생연도와 관계없이 매년 대상이라 짝수년도 출생도 차례일 수 있습니다.</p>
      </div>
      <h2>같은 해 다른 조건</h2>
      <p style="display:flex;flex-wrap:wrap;gap:8px 16px;">
        ${sameYear.map((x) => `<a href="${root}sheet/${profileKey(x)}/">${x.birthYear}년생 ${sexLabel(x.sex)} · ${aidLabel(x.aid)}</a>`).join('')}
      </p>
      <h2>이 검진표에 찍힌 항목</h2>
      <ul class="test-list">
        ${result.items.map((r) => `<li><a href="${root}test/${encodeURIComponent(r.item.slug)}/">${esc(r.item.name)}</a><span class="rule">${esc(r.item.ageRule)} · ${STAMP_TEXT[r.status]}</span></li>`).join('') || '<li>2027년에 해당하는 항목이 없습니다.</li>'}
      </ul>
    </div>
  </div>
</div>`;
  return pageShell({
    root,
    title: `${p.birthYear}년생 ${sexLabel(p.sex)} ${aidLabel(p.aid)} 2027 국가검진 무료 도장 ${result.counts.free}개 — 무료 도장`,
    desc,
    canonicalPath: `sheet/${key}/`,
    ogImage: `og/sheet-${key}.png`,
    body,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${p.birthYear}년생 ${sexLabel(p.sex)} ${aidLabel(p.aid)} 2027 국가검진표`,
      inLanguage: 'ko-KR',
      url: abs(`sheet/${key}/`),
      description: desc,
    }],
  });
}

// ---------- 소개·한계 ----------
function aboutPage() {
  const root = '../';
  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: '기준·계산 방법' }])}
    <p class="overline">무엇을 어떻게 계산했나</p>
    <h1>2027년 국가건강검진 무료 도장은 이렇게 계산합니다</h1>
    <p class="doc-lead">출생연도·성별·보험 구분(건강보험/의료급여) 세 가지를 넣으면, 2027년에 국가가 돈을 안 받고 해 주는 검사에만 도장이 찍힙니다. 규칙은 <code>data/checkup-rules-2027.json</code>에 출처와 함께 고정되어 있습니다.</p>
    <p class="doc-meta">기준 확인일 ${rules.meta.verifiedAtText} · 측정 주 ${esc(snapshot.week)} · 출처: GenRank.com</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc doc-grid">
    <article>
      <h2>1. 누가 대상인가</h2>
      <p>일반건강검진은 2년마다 <strong>출생연도 홀짝</strong>에 맞춰 실시합니다. 2027년은 홀수 해라서 <strong>홀수년도 출생자(끝자리 1·3·5·7·9)</strong>가 차례입니다. 2026년이 짝수년도 출생자 차례였던 것과 짝을 이룹니다.</p>
      <ul class="notes" style="border-top:0;padding-top:0;">
        <li><strong>건강보험</strong>: 지역가입자 세대주, 20세 이상 세대원·피부양자, 사무직 직장가입자 — 2년마다 홀수년도 출생자가 대상. 직장가입자 중 <strong>비사무직은 매년</strong> 대상이라 짝수년도 출생도 차례입니다(이 앱은 직업을 묻지 않아 ‘차례 아님’으로 표시될 수 있어요).</li>
        <li><strong>의료급여</strong>: 20~64세는 일반건강검진(2년마다 홀수년도 출생), 66세 이상은 의료급여 생애전환기검진. 65세는 노인복지법에 따른 지자체 일반건강진단으로 넘어갑니다.</li>
        <li>20세 미만은 대상이 아니며, 20세가 되는 해(출생연도 홀짝에 맞춘 해)가 첫 차례입니다.</li>
      </ul>
      <table class="spec" style="margin-top:14px;">
        <thead><tr><th>가입 유형</th><th>2027년 기준</th></tr></thead>
        <tbody>
          ${rules.meta.eligibilityGroups.map((g) => `<tr><th style="width:10.5em;">${esc(g.label)}</th><td><strong>${esc(g.cycle)}</strong><br><span style="font-size:12.5px;color:var(--ink-soft)">${esc(g.age)}${g.note ? ' · ' + esc(g.note) : ''}</span></td></tr>`).join('')}
        </tbody>
      </table>

      <h2>2. 어떤 항목이 찍히나</h2>
      <p>일반검진 공통항목은 공단이 전액 부담합니다. 성·연령별 항목은 해당 나이에만 들어가고, 2년·4년 주기는 출생연도 홀짝과 나이로 계산합니다. 국가암검진 6종은 일반검진과 별도로 나이·주기로 판정합니다.</p>
      <ul class="notes" style="border-top:0;padding-top:0;">
        <li>2027년 1월 1일 검진분부터 <strong>흉부 X선 검사 대상이 20세 이상에서 50세 이상으로 바뀝니다</strong>. 20~49세는 교사·간호사·용접원 등 고위험 직업군 70개 직종에 한시적으로만 지원합니다.</li>
        <li>‘우울증 검사(35~39세, 40~49세…)’처럼 구간 안에서 한 번 받는 검사는 어느 해에 받는지가 공단 지정이라 <strong>‘확인’ 도장</strong>으로 표시하고 무료 도장 수에 넣지 않습니다.</li>
        <li>간암·폐암 검진은 고위험군(간경변증·B형간염 항원 양성 등 / 30갑년 이상 흡연력)이어야 해서 체크해야 도장이 찍힙니다.</li>
      </ul>

      <h2>3. 도장 네 가지</h2>
      <table class="spec">
        <tbody>
          <tr><th>무료</th><td>본인부담이 확실히 없음 — 일반검진·생애전환기검진 전 항목, 대장암(분변잠혈), 자궁경부암(세포검사), 그리고 의료급여수급권자·건보료 하위 50%의 모든 암검진.</td></tr>
          <tr><th>무료*</th><td>건강보험료 하위 50% 이하이거나 의료급여이면 무료. 하위 50% 여부를 ‘모름’으로 둔 상태의 위암·유방암·간암·폐암 검진. 아래에서 ‘하위 50% 이하’나 ‘상위 50%’를 고르면 도장이 바뀝니다.</td></tr>
          <tr><th>10%</th><td>건강보험료 상위 50%로 골랐을 때 위암·유방암·간암·폐암 검진. 검사비의 10%를 냅니다(대장암·자궁경부암은 소득과 무관하게 무료).</td></tr>
          <tr><th>확인</th><td>고위험군 여부, 구간 1회 검사의 공단 지정 연도라서 이 화면만으로 확정할 수 없는 항목. 검진대상 조회가 필요합니다.</td></tr>
        </tbody>
      </table>

      <h2>4. AI가 부른 검진센터는 어떻게 옮겼나</h2>
      ${snapshot.apiConnected
        ? `<p>GenRank.com API v2를 2026-12-24에 호출해 <code>data/genrank-live-snapshot.json</code>을 만들었습니다. 쓴 경로는 <code>/runs</code>(최신 완료 주 ${esc(snapshot.week)}), <code>/categories/services-health-checkup/questions</code>(활성 질문 ${snapshot.questions.length}개 — 퇴역 3개 제외), <code>/questions/results</code>(질문 ${snapshot.questions.length}개 원문 ${snapshot.testMentions ? snapshot.testMentions.totalAnswers : 0}답), <code>/categories/services-health-checkup/rankings</code>(순위 ${snapshot.category.ranking.length}곳), <code>/categories/services-health-checkup/matrix</code>(AI별 4주 언급 수), <code>/models</code>(패널 ${snapshot.panel.length}곳 가중치), <code>/methodology</code>(${esc(snapshot.methodology)})입니다. 1차 공개 페이지 스냅샷(<code>data/genrank-public-snapshot.json</code>)과 대조해 순위·점수·4주 언급 수·질문 8개·패널 가중치가 모두 같은 값임을 확인했습니다. 질문별 상위 10곳의 점수·95% CI와 9주 순위 추이는 API v2에 같은 필드가 없어 공개 페이지 값을 유지했습니다(9주 추이는 <code>/history</code>로 14개 기관 일치 확인).</p>
      <p><strong>AI 답변 원문 검수</strong>: <code>/questions/results</code>로 받은 ${snapshot.testMentions ? snapshot.testMentions.totalAnswers : 0}답 전부를 <code>data/dictionary.json</code> 검사 사전(31종, v2)으로 세고 <code>checkup-rules-2027.json</code>과 하나씩 대조했습니다. 결과는 <code>data/genrank-answer-audit.json</code>과 첫 화면의 “AI가 말한 검사”·검수표에 있습니다.</p>`
        : `<p>GenRank.com 건강검진센터 카테고리의 2026-52주(2026-12-20 에디션, 방법론 v7.2) 공개 페이지를 2026-12-24에 읽어 <code>data/genrank-public-snapshot.json</code>에 옮겼습니다. 순위 50곳, 질문 8개의 상위 10곳과 AI 답변에 나온 이름, AI별 언급 수, 순위 추이, 자주 인용된 출처가 들어 있습니다. <strong>API 키가 없어서 원문 답변(<code>response_text</code>)은 받지 못했고, 검사 이름을 세는 표는 비워 두었습니다.</strong> 키를 넣고 <code>scripts/fetch_genrank.mjs</code>를 돌리면 원문에서 검사 이름을 뽑아 <code>data/genrank-live-snapshot.json</code>을 만들고, 빌드는 그 파일을 우선 사용합니다.</p>`}
      <p><strong>GenRank.com 점수는 품질 순위가 아닙니다.</strong> AI 답변이 그 기관 이름을 얼마나 자주, 얼마나 앞에서 말했는지를 점수로 바꾼 값입니다. 국민건강보험공단은 11위(40.3점)인데, 이는 공단이 국가검진을 운영하는 기관이라 ‘추천 검진센터’로 자주 불리지 않는 성격도 반영합니다.</p>

      <h2>5. 주간 자동 갱신과 호출 경로</h2>
      <p>GitHub Actions <code>.github/workflows/update-genrank.yml</code>이 매주 <strong>월요일 07:00 KST</strong>(cron <code>0 22 * * 0</code> UTC)에 <code>scripts/fetch_genrank.mjs</code>를 돌려 새 측정 주를 받고, 바뀐 스냅샷·검수표를 커밋한 뒤 이 사이트를 다시 배포합니다. 수동 실행은 <code>workflow_dispatch</code>입니다.</p>
      <table class="spec">
        <thead><tr><th style="width:4.6em;">메서드</th><th>전체 경로</th></tr></thead>
        <tbody>
          <tr><td>GET</td><td><code>/api/v2/runs?language=ko</code> — 최신 완료 주(week_start·에디션·방법론)</td></tr>
          <tr><td>GET</td><td><code>/api/v2/categories/services-health-checkup/questions?language=ko&amp;limit=200</code> — 활성 질문 8개</td></tr>
          <tr><td>GET</td><td><code>/api/v2/questions/results?language=ko&amp;slugs={질문 8개}</code> — 질문 8개 × AI 6곳 원문 48답</td></tr>
          <tr><td>GET</td><td><code>/api/v2/models?language=ko</code> — 측정 패널 6곳과 가중치</td></tr>
          <tr><td>GET</td><td><code>/api/v2/methodology?language=ko</code> — 방법론 버전(v7.2)</td></tr>
          <tr><td>GET</td><td><code>/api/v2/categories/services-health-checkup?language=ko</code> — 카테고리 요약</td></tr>
          <tr><td>GET</td><td><code>/api/v2/categories/services-health-checkup/rankings?language=ko&amp;week=2026-12-20</code> — 순위 50곳</td></tr>
          <tr><td>GET</td><td><code>/api/v2/categories/services-health-checkup/matrix?language=ko&amp;limit=15</code> — AI별 4주 언급 표</td></tr>
        </tbody>
      </table>
      <p>대조용으로 한 번만 호출: <code>GET /api/v2/categories/services-health-checkup/history?weeks=9&amp;top=15&amp;entity=국민건강보험공단&amp;language=ko</code> (9주 순위 추이 14개 기관 일치 확인 — 스크립트는 호출하지 않음).</p>
      <p><strong>검진표 행별 AI 경고</strong>: 원문 48답 검수표(<code>data/genrank-answer-audit.json</code>)와 검사 집계(<code>data/genrank-live-snapshot.json</code>의 <code>testMentions</code>)를 <code>src/ai-alerts.js</code>가 검사별로 이어, 각 도장 행 옆에 근거 숫자와 GenRank.com 질문 페이지 링크를 답니다. 모든 링크에는 <code>data-genrank-link</code> 속성이 붙고, 전체 목록은 <code>genrank-links.json</code>에 있습니다.</p>

      <h2>6. 쓴 도구와 역할</h2>
      <p>기획·결정·검수·제출: 참가자 본인. 코드 초안·데이터 정리·문구 초안: AI 어시스턴트 ‘도비’. 데이터: GenRank.com 공개 페이지(및 연결 시 API v2), 국민건강보험공단·보건복지부·질병관리청·국립암센터 공개 자료. 코드·규칙·출처는 이 저장소에 모두 공개되어 있습니다.</p>

      <h2>주요 출처</h2>
      <ul class="sources">
        ${rules.meta.sources.map((s) => `<li><span class="org">${esc(s.org)}</span><a href="${s.url}" target="_blank" rel="noopener">${esc(s.title)} ↗</a> <span>· 확인 ${s.checkedAt} · ${esc(s.shows)}</span></li>`).join('')}
      </ul>
    </article>
    <aside>
      <div class="aside-box">
        <h3>바로 써 보기</h3>
        <p><a class="btn btn-solid" href="${root}index.html">무료 도장 첫 화면</a></p>
      </div>
      <div class="aside-box">
        <h3>데이터 파일</h3>
        <ul class="sources">
          <li><a href="${root}data/snapshot.json">data/snapshot.json</a> — 화면에 쓴 GenRank 스냅샷</li>
          <li>data/checkup-rules-2027.json — 국가검진 규칙과 출처</li>
          <li>scripts/fetch_genrank.mjs — 주간 API 수집</li>
        </ul>
      </div>
      <div class="aside-box">
        <h3>출처</h3>
        <p>출처: GenRank.com</p>
      </div>
    </aside>
  </div>
</div>`;
  return pageShell({
    root,
    title: '기준·계산 방법 — 무료 도장',
    desc: `2027년 국가건강검진 대상(홀수년도 출생), 무료 도장 네 가지(무료·무료*·10%·확인), 흉부 X선 50세 이상 개편, AI 48답 행별 경고, GenRank.com ${snapshot.week} 스냅샷 계산 방법·주간 갱신·호출 API 경로·출처.`,
    canonicalPath: 'about/',
    ogImage: 'og/about.png',
    body,
  });
}

function limitsPage() {
  const root = '../';
  const body = `
<header class="doc-head">
  <div class="wrap">
    ${breadcrumb(root, [{ label: '무료 도장' }, { label: '한계와 확인할 것' }])}
    <p class="overline">이 화면이 모르는 것</p>
    <h1>한계와 확인할 것</h1>
    <p class="doc-lead">과장하지 않으려고, 이 검진표가 확정할 수 없는 것을 모두 적습니다. 최종 확인은 국민건강보험공단 ‘검진대상 조회’와 검진기관입니다.</p>
  </div>
</header>
<div class="doc-body">
  <div class="wrap doc">
    <h2>국가검진</h2>
    <ul class="notes" style="border-top:0;padding-top:0;">
      <li><strong>2027년 검진 안내문은 아직 나오지 않았습니다.</strong> 2026년 공표 기준과 2027년 시행 예정 개편(흉부 X선 50세 이상)을 적용해 계산했으므로, 안내문이 나오면 대상·항목이 달라질 수 있습니다.</li>
      <li><strong>직업 구분을 묻지 않습니다.</strong> 직장가입자 비사무직은 출생연도와 관계없이 매년 대상이고, 20~49세 고위험 직종(교사·간호사·용접원 등 70개)은 흉부 X선을 한시적으로 받을 수 있습니다. 이 앱은 둘 다 도장으로 반영하지 않습니다.</li>
      <li><strong>지역가입자 세대주</strong>는 연령 조건 없이 대상으로 안내되지만 이 앱은 20세 미만을 제외합니다.</li>
      <li><strong>건강보험료 하위 50% 기준</strong>은 전년도 11월 부과액으로 해마다 바뀝니다. 앱에서는 ‘모름·하위 50% 이하·상위 50%’를 직접 고르게 하고, 실제 해당 여부는 공단 조회로 확인해야 합니다.</li>
      <li><strong>우울증 검사의 35세 이후 1회</strong>, <strong>의료급여 생애전환기 우울증</strong>은 구간 안 어느 해가 본인 차례인지 공단이 정하므로 ‘확인’ 도장으로만 표시합니다.</li>
      <li><strong>간암·폐암 검진</strong>은 고위험군 기준을 사용자가 체크해야 찍힙니다. 실제 자격은 검진대상 조회와 문진표로 정해집니다.</li>
      <li><strong>비용</strong>은 국가검진 항목 기준입니다. 수면내시경·헬리코박터 검사·용종 제거·조직검사 등 추가 선택 비용과 검진기관의 비급여 항목은 들어 있지 않습니다. 금액을 단정하지 않으니 병원에 물어보세요.</li>
      <li><strong>의학적 판단이 아닙니다.</strong> 검진 주기·항목은 의사와 상담해 개인 위험에 맞춰 조정할 수 있습니다.</li>
    </ul>

    <h2>GenRank.com 데이터</h2>
    <ul class="notes" style="border-top:0;padding-top:0;">
      <li><strong>2026-52주 ${snapshot.apiConnected ? 'API v2 스냅샷' : '공개 페이지 스냅샷'}</strong>입니다. 점수·순위·이름은 주마다 바뀝니다.</li>
      <li><strong>${snapshot.apiConnected ? `AI 답변 원문 검사 이름 집계는 사전 정규식 추출입니다(사전 v${esc(String(snapshot.testMentions?.dictionaryVersion || 2))}, 31종).` : 'AI 답변 원문에서 검사 이름을 세는 표는 아직 비어 있습니다.'}</strong> ${snapshot.apiConnected ? '사전에 없는 표현(동의어·줄임말)은 놓칠 수 있어, 48답 전수를 하나씩 대조한 검수표(<code>data/genrank-answer-audit.json</code>)를 함께 공개합니다. 분변잠혈검사·자궁경부암 검진처럼 원문에 한 번도 안 나온 항목은 0답으로 셉니다.' : '2026-12-24 기준 API 키가 없어 공개 페이지에 보이는 기관·브랜드 이름만 옮겼습니다. 검사 이름 통계를 지어내지 않았습니다.'}</li>
      <li>질문별 상위 10곳의 점수·95% 신뢰구간과 9주 순위 추이는 API v2에 같은 필드가 없어 GenRank.com 공개 질문 페이지 값을 유지했습니다. 나머지(카테고리 순위 50곳·질문 8개·모델 가중치·4주 언급 수·원문 답변)는 API v2 응답값입니다.</li>
      <li><strong>도장 옆 AI 경고는 원문 48답의 사전 31종 집계와 전수 검수표에서만 계산합니다.</strong> 사전에 없는 검사 이름에는 경고가 붙지 않고 “AI 48답 사전 대조 항목 아님”으로 표시됩니다. 숫자를 지어내지 않으며, 새 측정 주가 바뀌면 문구와 숫자도 함께 바뀝니다.</li>
      <li><strong>GenRank.com 점수는 의료 품질·가격·친절도 순위가 아닙니다.</strong> AI 답변에 이름이 나온 빈도와 순서를 반영한 값입니다. ‘제외’로 표시된 항목(예: 국가건강검진)은 브랜드가 아니라고 GenRank.com이 분류한 것입니다.</li>
      <li>측정 패널 가중치와 방법론(v7.2)은 GenRank.com 공개 페이지를 따랐습니다. v7.3은 2026-12-27부터 한국 지수에 적용 예정이라고 안내되어 있습니다.</li>
    </ul>

    <h2>확인 순서</h2>
    <ol class="steps" style="margin-top:8px;">
      <li><h3>공단 검진대상 조회</h3><p><a class="inline" href="${rules.meta.links.myTarget}" target="_blank" rel="noopener">국민건강보험공단 검진대상 조회 ↗</a> 또는 모바일 앱 ‘건강보험25시’. 일반검진과 암검진을 따로 확인하세요.</p></li>
      <li><h3>검진기관 찾기·전화</h3><p><a class="inline" href="${rules.meta.links.findClinic}" target="_blank" rel="noopener">검진기관 찾기 ↗</a>에서 기관마다 일반·구강·암종별 지정 여부와 장비(폐기능·골밀도·수면내시경)를 확인하세요.</p></li>
      <li><h3>비급여 비용 묻기</h3><p>수면내시경·헬리코박터·용종 제거 등은 검진기관에 비급여 비용을 먼저 물어보세요.</p></li>
    </ol>
    <p style="margin-top:20px;"><a class="btn btn-solid" href="${root}index.html">내 2027 검진표 찍기</a> <a class="btn btn-line" href="${root}about/">계산 방법 보기</a></p>
  </div>
</div>`;
  return pageShell({
    root,
    title: '한계와 확인할 것 — 무료 도장',
    desc: '2027년 국가건강검진 무료 도장이 확정할 수 없는 것: 2027 안내문 발송 전 기준, 비사무직·고위험 직종, 건보료 하위 50%, 고위험군, AI 48답 행별 경고의 사전·검수 한계, GenRank.com 공개 페이지 유지 항목.',
    canonicalPath: 'limits/',
    ogImage: 'og/limits.png',
    body,
  });
}

function notFoundPage() {
  const root = '../';
  const body = `<div class="wrap notfound"><p class="overline">404</p><h1>이 검진표는 없어요</h1><p>주소를 다시 확인하거나 <a href="${root}index.html">무료 도장 첫 화면</a>에서 출생연도를 넣어 보세요.</p></div>`;
  return pageShell({
    root,
    title: '페이지를 찾을 수 없어요 — 무료 도장',
    desc: '요청한 페이지를 찾을 수 없습니다. 무료 도장 첫 화면에서 2027 국가건강검진 무료 항목을 확인하세요.',
    canonicalPath: '404.html',
    body,
  });
}

// ---------- 빌드 ----------
rmrf(DIST);
fs.mkdirSync(DIST, { recursive: true });
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
for (const f of ['styles.css', 'app.js', 'engine.js', 'render.js', 'ai-alerts.js']) {
  fs.copyFileSync(path.join(SRC, f), path.join(DIST, 'assets', f));
}
copyDir(PUBLIC, DIST);
// 주차·한계 페이지의 고유 공유 그림(주차가 바뀌어도 항상 파일이 있도록 빌드 때 복사)
fs.copyFileSync(path.join(PUBLIC, 'og/home.png'), path.join(DIST, 'og', `week-${snapshot.week}.png`));
fs.copyFileSync(path.join(PUBLIC, 'og/about.png'), path.join(DIST, 'og/limits.png'));
write('.nojekyll', '');

// 홈
{
  const home = homeBody();
  write('index.html', pageShell({
    root: './',
    title: '무료 도장 — 검진센터 전화 전 30초, AI가 놓친 무료 항목·비급여 함정 방어 수검표 (2027)',
    desc: `출생연도·성별·보험만 넣으면 2027년 국가건강검진 무료 도장과 함께 GenRank.com AI 48답이 놓친 무료 항목·비급여 함정을 행마다 경고합니다. 빨강·남색 고무도장 수검표, 전화 문장 복사·PNG 저장·캘린더(.ics).`,
    canonicalPath: '',
    ogImage: 'og/home.png',
    body: home.body,
    scripts: home.scripts,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '무료 도장',
        url: SITE_URL,
        applicationCategory: 'HealthApplication',
        operatingSystem: 'Any',
        inLanguage: 'ko-KR',
        description: 'AI가 추천한 검진 중 2027년 국가가 돈을 안 받는 검사에만 무료 도장이 찍히고, GenRank.com AI 48답이 놓친 무료 항목·비급여 함정을 행마다 경고하는 정적 웹앱',
        isBasedOn: snapshot.category.url,
        citation: '출처: GenRank.com',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: '무료 도장',
        url: SITE_URL,
        inLanguage: 'ko-KR',
      },
    ],
  }));
}

// 문서
write('about/index.html', aboutPage());
write('limits/index.html', limitsPage());
write(`week/${snapshot.week}/index.html`, weekPage());
write('404.html', notFoundPage());

// 검사
for (const item of rules.items) {
  write(`test/${item.slug}/index.html`, testPage(item));
}
// 질문
for (const q of snapshot.questions) {
  write(`ai/${q.slug}/index.html`, questionPage(q));
}
// 센터 상위 30
for (const c of topCenters) {
  const slug = centerSlug(c.entityUrl);
  if (!slug) continue;
  write(`center/${slug}/index.html`, centerPage(c));
}
// 사람별 검진표 1950–2012 × 성별 × 보험
const sheetUrls = [];
const ogManifest = [];
for (let y = 1950; y <= 2012; y += 1) {
  for (const sex of ['f', 'm']) {
    for (const aid of ['h', 'm']) {
      const p = normalizeProfile({ birthYear: y, sex, aid });
      const key = profileKey(p);
      const rel = `sheet/${key}/index.html`;
      write(rel, sheetPage(p));
      sheetUrls.push(`sheet/${key}/`);
      const r = computeCheckup(rules, p);
      const names = r.stampItems.map((x) => x.item.shortName || x.item.name).slice(0, 3).join(', ');
      ogManifest.push({
        file: `sheet-${key}.png`,
        profile: r.profileText,
        title: `${y}년생 ${sexLabel(sex)} · 2027 국가검진`,
        sub: r.counts.free > 0
          ? `무료 도장 ${r.counts.free}개${names ? ' · ' + names : ''}${r.counts.check ? ` · 확인 ${r.counts.check}` : ''}`
          : `${r.statusHeadline} · 다음 차례 ${r.nextYear}년`,
        stamp: r.counts.free > 0 ? '무료' : String(r.nextYear || '—'),
        color: r.counts.free > 0 ? 'red' : 'gray',
        dashed: r.counts.free === 0,
      });
    }
  }
}
write('og-manifest.json', JSON.stringify(ogManifest, null, 2));

// GenRank.com 링크 목록 (data-genrank-link가 붙은 모든 <a> — 검증·문서용)
{
  const grLinks = new Map();
  const pageList = [];
  (function collect(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) collect(p);
      else if (e.name.endsWith('.html')) pageList.push(p);
    }
  })(DIST);
  for (const p of pageList) {
    const rel = path.relative(DIST, p).split(path.sep).join('/');
    const html = fs.readFileSync(p, 'utf8');
    for (const tag of html.match(/<a\b[^>]*>/g) || []) {
      const kindM = tag.match(/data-genrank-link="([a-z]+)"/);
      const hrefM = tag.match(/href="(https:\/\/www\.genrank\.com\/[^"]+)"/);
      if (!kindM || !hrefM) continue;
      const href = hrefM[1].replace(/&amp;/g, '&');
      if (!grLinks.has(href)) grLinks.set(href, { url: href, kind: kindM[1], pages: new Set() });
      grLinks.get(href).pages.add(rel);
    }
  }
  const links = [...grLinks.values()]
    .map((x) => ({ url: x.url, kind: x.kind, pageCount: x.pages.size, samplePages: [...x.pages].slice(0, 3) }))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.url.localeCompare(b.url));
  const byKind = {};
  for (const l of links) byKind[l.kind] = (byKind[l.kind] || 0) + 1;
  write('genrank-links.json', JSON.stringify({ week: snapshot.week, edition: snapshot.edition, total: links.length, byKind, links }, null, 2));
  console.log(`genrank links: ${links.length} unique (${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(', ')})`);
}

// snapshot.json (다시 불러오기·투명성용)
write('data/snapshot.json', JSON.stringify(snapshot, null, 2));
if (answerAudit) write('data/answer-audit.json', JSON.stringify(answerAudit, null, 2));

// sitemap
const urls = [
  { loc: '', pr: '1.0' },
  { loc: 'about/', pr: '0.5' },
  { loc: 'limits/', pr: '0.4' },
  { loc: `week/${snapshot.week}/`, pr: '0.6' },
  ...rules.items.map((i) => ({ loc: `test/${i.slug}/`, pr: '0.7' })),
  ...snapshot.questions.map((q) => ({ loc: `ai/${q.slug}/`, pr: '0.7' })),
  ...topCenters.map((c) => ({ loc: `center/${centerSlug(c.entityUrl)}/`, pr: '0.5' })),
  ...sheetUrls.map((s) => ({ loc: s, pr: '0.6' })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(abs(u.loc))}</loc><lastmod>${BUILD_DATE}</lastmod><priority>${u.pr}</priority></url>`).join('\n')}
</urlset>
`;
write('sitemap.xml', sitemap);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);

// 결과 요약
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(p);
  }
})(DIST);
const htmlCount = files.filter((f) => f.endsWith('.html')).length;
const sizeKB = Math.round(files.reduce((s, f) => s + fs.statSync(f).size, 0) / 1024);
console.log(`built ${htmlCount} html files, ${files.length} files, ${sizeKB} KB → ${DIST}`);
console.log(`snapshot: ${snapshot.source} (apiConnected=${snapshot.apiConnected}) week=${snapshot.week} edition=${snapshot.edition}`);
