// 무료 도장 클라이언트 스크립트 (홈 화면)
// 1) 파일 상단: 정적 HTML의 규칙·스냅샷 읽기 + AI 자료 다시 불러오기 상태 UI
//    (정상 · 3초 지연 · 12초 타임아웃/오류 · 빈 결과 · 재시도)
// 2) 아래: 검진표 다시 찍기, 복사·PNG 저장·.ics 내려받기

import {
  computeCheckup,
  normalizeProfile,
  profileFromQuery,
  queryFromProfile,
  buildIcs,
} from './engine.js';
import { renderResult, STAMP_TEXT, esc } from './render.js';
import { createAiContext, attachAi } from './ai-alerts.js';

function readJson(id, fallback = null) {
  const el = document.getElementById(id);
  if (!el) return fallback;
  try {
    return JSON.parse(el.textContent);
  } catch (_) {
    return fallback;
  }
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const rules = readJson('rules-data');
const snapshot = readJson('snapshot-data');
const answerAudit = readJson('audit-data');
const aiCtx = snapshot ? createAiContext(snapshot, answerAudit) : null;
const snapshotWeek = (snapshot && snapshot.week) || '2026-52';

// ----- AI 자료 다시 불러오기: 정상 · 3초 지연 · 오류(12초 타임아웃/네트워크) · 빈 결과 -----
// DOM: #reload-ai(버튼) · #reload-status(role=status) · #ai-error(role=alert) · #retry-ai · #ai-empty(role=status)
function bindAiReloadStatus() {
  const reloadBtn = $('#reload-ai');
  const reloadStatus = $('#reload-status');
  const aiErrorBox = $('#ai-error');
  const aiEmptyBox = $('#ai-empty');
  if (!reloadBtn || !reloadStatus) return;

  const failText = `AI 답을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요. 지금 화면의 ${snapshotWeek}주 자료는 그대로 볼 수 있어요.`;
  let slowTimer = null;
  let busy = false;

  const runCheck = async () => {
    if (busy) return;
    busy = true;
    reloadBtn.disabled = true;
    if (aiErrorBox) aiErrorBox.hidden = true;
    if (aiEmptyBox) aiEmptyBox.hidden = true;
    reloadStatus.textContent = 'GenRank.com 공개 자료를 다시 확인하는 중이에요…';
    reloadStatus.className = 'reload-status is-loading';
    reloadStatus.setAttribute('aria-busy', 'true');
    slowTimer = setTimeout(() => {
      reloadStatus.textContent = '응답이 3초 넘게 오고 있어요. 기다리면 이어서 불러옵니다…';
      reloadStatus.className = 'reload-status is-slow';
    }, 3000);
    const ctrl = new AbortController();
    const hardTimer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(`data/snapshot.json?ts=${Date.now()}`, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || typeof data !== 'object' || !data.week || !Array.isArray(data.questions) || !data.questions.length) {
        if (aiEmptyBox) aiEmptyBox.hidden = false;
        reloadStatus.textContent = `아직 받은 AI 자료가 비어 있어요. 숫자를 지어내지 않고, 지금 화면의 ${snapshotWeek}주 자료를 그대로 보여 드립니다. 다음 주 월요일 07:00 KST에 다시 받습니다.`;
        reloadStatus.className = 'reload-status is-empty';
        return;
      }
      if (!snapshot || data.week === snapshot.week) {
        reloadStatus.textContent = `확인했어요. 지금이 최신 측정 주(${data.week} · ${data.edition} 에디션 · 방법론 ${data.methodology})예요.`;
      } else {
        reloadStatus.textContent = `새 측정 주(${data.week} · ${data.edition} 에디션)가 나왔어요. 새로 고침하면 반영됩니다.`;
      }
      reloadStatus.className = 'reload-status is-ok';
    } catch (err) {
      if (aiErrorBox) aiErrorBox.hidden = false;
      reloadStatus.textContent = failText;
      reloadStatus.className = 'reload-status is-error';
    } finally {
      clearTimeout(slowTimer);
      clearTimeout(hardTimer);
      reloadBtn.disabled = false;
      reloadStatus.removeAttribute('aria-busy');
      busy = false;
    }
  };

  reloadBtn.addEventListener('click', runCheck);
  const retryBtn = $('#retry-ai');
  if (retryBtn) retryBtn.addEventListener('click', runCheck);

  // 스냅샷·규칙 데이터를 읽지 못했으면 첫 화면부터 오류 상태를 보여 줍니다.
  if (!snapshot || !rules) {
    if (aiErrorBox) aiErrorBox.hidden = false;
    reloadStatus.textContent = failText;
    reloadStatus.className = 'reload-status is-error';
  }
}

const DEFAULT_PROFILE = { birthYear: 1999, sex: 'f', aid: 'h', low50: 'unknown', liverHighRisk: false, lungHighRisk: false };
const FONT_SERIF = '"Gowun Batang", "Noto Serif CJK KR", "Batang", serif';
const FONT_SANS = '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const PAGE_URL = location.href.split('?')[0].split('#')[0];

let profile = normalizeProfile({ ...DEFAULT_PROFILE, ...profileFromQuery(location.search) });
let current = attachAi(computeCheckup(rules, profile), aiCtx);
let toastTimer = null;

const yearInput = $('#year');
const resultBox = $('#sheet-result');
const askPreview = $('#ask-preview');
const toast = $('#toast');

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2800);
}

function syncControls() {
  if (yearInput) yearInput.value = String(profile.birthYear);
  $$('[data-sex]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sex === profile.sex)));
  $$('[data-aid]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.aid === profile.aid)));
}

function render({ animate = true, focusSel = null } = {}) {
  current = attachAi(computeCheckup(rules, profile), aiCtx);
  if (resultBox) resultBox.innerHTML = renderResult(current, { prefix: '', interactive: true, animate });
  if (askPreview) askPreview.textContent = current.askText;
  document.title = `${profile.birthYear}년생 ${current.sexText} 2027 국가검진 무료 도장 ${current.counts.free}개 — 무료 도장`;
  const qs = queryFromProfile(current.profile);
  try {
    history.replaceState(null, '', `${location.pathname}?${qs}${location.hash || ''}`);
  } catch (_) { /* file:// 등에서 실패해도 화면은 동작 */ }
  if (focusSel) {
    const el = $(focusSel, resultBox);
    if (el) el.focus({ preventScroll: true });
  }
  window.__muryo = { getResult: () => current };
}

function updateFromInputs(patch, opts = {}) {
  profile = normalizeProfile({ ...profile, ...patch });
  syncControls();
  render(opts);
}

// ----- 입력 -----
if (yearInput) {
  yearInput.value = String(profile.birthYear);
  yearInput.addEventListener('input', () => {
    const digits = yearInput.value.replace(/\D/g, '').slice(0, 4);
    if (yearInput.value !== digits) yearInput.value = digits;
    if (digits.length !== 4) return;
    const y = Number(digits);
    if (y < 1920 || y > 2020) {
      showToast('출생연도를 1920~2020 사이로 넣어 주세요');
      return;
    }
    updateFromInputs({ birthYear: y });
  });
  yearInput.addEventListener('blur', () => {
    if (yearInput.value.length !== 4) yearInput.value = String(profile.birthYear);
  });
}

$$('[data-sex]').forEach((btn) => btn.addEventListener('click', () => updateFromInputs({ sex: btn.dataset.sex })));
$$('[data-aid]').forEach((btn) => btn.addEventListener('click', () => updateFromInputs({ aid: btn.dataset.aid })));

if (resultBox) {
  resultBox.addEventListener('click', (e) => {
    const low = e.target.closest('[data-low]');
    if (low) updateFromInputs({ low50: low.dataset.low }, { focusSel: `[data-low="${low.dataset.low}"]` });
  });
  resultBox.addEventListener('change', (e) => {
    const flag = e.target.closest('[data-flag]');
    if (flag) updateFromInputs({ [flag.dataset.flag]: flag.checked }, { focusSel: `[data-flag="${flag.dataset.flag}"]` });
  });
}

// ----- 복사 -----
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { /* 아래 대체 경로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

// ----- .ics -----
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function downloadIcs() {
  const ics = buildIcs(current, new Date());
  const name = `무료도장_${current.profile.birthYear}${current.profile.sex === 'f' ? '여' : '남'}_국가검진일정.ics`;
  downloadBlob(new Blob(['\ufeff', ics], { type: 'text/calendar;charset=utf-8' }), name);
  showToast('캘린더 파일(.ics)을 내려받았어요');
}

// ----- PNG -----
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawStamp(ctx, x, y, status, size = 116) {
  const palette = {
    free: '#b3261e',
    conditional: '#b3261e',
    partial: '#1b3558',
    check: '#6b6453',
  };
  const color = palette[status] || palette.free;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-7 * Math.PI / 180);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 4.5;
  if (status === 'conditional') ctx.setLineDash([9, 7]);
  if (status === 'check') { ctx.setLineDash([2, 6]); ctx.lineWidth = 3.5; }
  ctx.beginPath();
  ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
  ctx.stroke();
  if (status === 'free' || status === 'partial') {
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, size / 2 - 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font = `700 ${status === 'check' ? 30 : 34}px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(STAMP_TEXT[status], 0, 2);
  ctx.restore();
}

async function makePngBlob() {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.all([
        document.fonts.load(`700 40px "Gowun Batang"`),
        document.fonts.load(`400 24px "IBM Plex Sans KR"`),
      ]);
      await document.fonts.ready;
    } catch (_) { /* 글꼴 대기 실패해도 기본 글꼴로 그림 */ }
  }
  const W = 1080;
  const padX = 72;
  const contentW = W - padX * 2;
  const rowGap = 26;
  const rowPad = 22;

  // 먼저 줄 높이를 계산하기 위한 임시 캔버스
  const measure = document.createElement('canvas').getContext('2d');
  const textW = contentW - 46 - 196;
  const rowLayouts = current.items.map((entry) => {
    measure.font = `700 37px ${FONT_SERIF}`;
    const nameLines = wrapText(measure, entry.item.name, textW);
    measure.font = `400 21px ${FONT_SANS}`;
    const metaLines = wrapText(measure, `${entry.item.ageRule} · ${entry.item.sheetTest || entry.item.test}`, textW).slice(0, 3);
    const hintLine = entry.status === 'conditional' || entry.status === 'partial'
      ? '건보료 하위 50%·의료급여면 무료 · 상위 50%는 검사비 10%'
      : entry.status === 'check'
        ? (entry.item.eligibility?.requires === 'liverHighRisk' ? '간암 고위험군이면 무료' : entry.item.eligibility?.requires === 'lungHighRisk' ? '폐암 고위험군이면 무료' : '공단 지정 연도 확인')
        : '';
    const hintLines = hintLine ? wrapText(measure, hintLine, textW) : [];
    const height = rowPad * 2 + nameLines.length * 47 + metaLines.length * 29 + hintLines.length * 27 + 14;
    return { entry, nameLines, metaLines, hintLines, height: Math.max(height, 132) };
  });
  const rowsH = rowLayouts.reduce((s, r) => s + r.height + rowGap, 0);
  const notesLines = [];
  measure.font = `400 21px ${FONT_SANS}`;
  for (const n of current.notes.slice(0, 3)) {
    notesLines.push(...wrapText(measure, '— ' + n, contentW).slice(0, 3));
  }
  const headH = 330;
  const notesH = notesLines.length ? notesLines.length * 31 + 30 : 0;
  const footH = 96;
  const H = headH + (current.items.length ? rowsH : 180) + notesH + footH + 40;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 종이
  ctx.fillStyle = '#fcf8ec';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#1e1b16';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(30,27,22,.35)';
  ctx.strokeRect(32, 32, W - 64, H - 64);

  let y = padX + 18;
  // 제목
  ctx.fillStyle = '#1e1b16';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 42px ${FONT_SERIF}`;
  ctx.fillText('2027년 국가건강검진 수검표', padX, y + 30);
  ctx.font = `500 20px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5b5444';
  ctx.fillText('무료 도장 · 2027', W - padX, y + 26);
  y += 52;
  ctx.strokeStyle = '#1e1b16';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();

  // 프로필
  y += 46;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5b5444';
  ctx.font = `500 23px ${FONT_MONO}`;
  ctx.fillText(current.profileText, padX, y);
  y += 56;
  ctx.fillStyle = '#1e1b16';
  ctx.font = `700 40px ${FONT_SERIF}`;
  const statusLines = wrapText(ctx, current.statusHeadline, contentW);
  for (const line of statusLines) { ctx.fillText(line, padX, y); y += 50; }
  y += 6;
  ctx.font = `500 25px ${FONT_SANS}`;
  ctx.fillStyle = '#5b5444';
  ctx.fillText(`무료 도장 ${current.counts.free}개` + (current.counts.conditional ? ` · 조건부 무료 ${current.counts.conditional}개` : '') + (current.counts.partial ? ` · 10% 부담 ${current.counts.partial}개` : '') + (current.counts.check ? ` · 확인 필요 ${current.counts.check}개` : ''), padX, y);
  y += 28;
  ctx.strokeStyle = '#b8ad94';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([9, 8]);
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();
  ctx.setLineDash([]);
  y += 28;

  if (current.items.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5b5444';
    ctx.font = `700 44px ${FONT_SERIF}`;
    ctx.fillText(current.nextYear ? `다음 차례는 ${current.nextYear}년` : '해당 검사 없음', W / 2, y + 70);
    ctx.font = `400 25px ${FONT_SANS}`;
    ctx.fillText('2027년은 정기 국가검진 차례가 아니에요.', W / 2, y + 118);
    ctx.textAlign = 'left';
    y += 180;
  } else {
    rowLayouts.forEach((row, i) => {
      const { entry, nameLines, metaLines, hintLines, height } = row;
      ctx.fillStyle = '#7d7563';
      ctx.font = `500 19px ${FONT_MONO}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), padX, y + 32);
      let ty = y + 36;
      ctx.fillStyle = '#1e1b16';
      ctx.font = `700 37px ${FONT_SERIF}`;
      for (const line of nameLines) { ctx.fillText(line, padX + 46, ty); ty += 47; }
      ctx.fillStyle = '#5b5444';
      ctx.font = `400 21px ${FONT_SANS}`;
      for (const line of metaLines) { ctx.fillText(line, padX + 46, ty); ty += 29; }
      if (hintLines.length) {
        ctx.fillStyle = entry.status === 'check' ? '#7d7563' : entry.status === 'partial' ? '#1b3558' : '#8d1c16';
        ctx.font = `500 21px ${FONT_SANS}`;
        for (const line of hintLines) { ctx.fillText(line, padX + 46, ty); ty += 27; }
      }
      drawStamp(ctx, W - padX - 72, y + height / 2, entry.status, 116);
      y += height;
      ctx.strokeStyle = '#d4cab3';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padX, y + rowGap / 2 - 6); ctx.lineTo(W - padX, y + rowGap / 2 - 6); ctx.stroke();
      y += rowGap;
    });
  }

  if (notesLines.length) {
    y += 12;
    ctx.fillStyle = '#5b5444';
    ctx.font = `400 21px ${FONT_SANS}`;
    for (const line of notesLines) { ctx.fillText(line, padX, y); y += 31; }
  }

  // 바닥
  const fy = H - 74;
  ctx.strokeStyle = '#1e1b16';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(padX, fy - 34); ctx.lineTo(W - padX, fy - 34); ctx.stroke();
  ctx.fillStyle = '#5b5444';
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillText('기준 확인 2026-12-24 · 출처: GenRank.com · 국가검진 기준: 국민건강보험공단·보건복지부', padX, fy);
  ctx.font = `500 19px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText('개인별 대상은 공단 조회로 확인', W - padX, fy + 28);
  ctx.textAlign = 'left';

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

async function downloadPng() {
  try {
    showToast('검진표를 그리는 중이에요…');
    const blob = await makePngBlob();
    if (!blob) throw new Error('no blob');
    const name = `무료도장_${current.profile.birthYear}${current.profile.sex === 'f' ? '여' : '남'}_2027검진표.png`;
    downloadBlob(blob, name);
    showToast('검진표 PNG를 저장했어요. 가족에게 보내 보세요');
  } catch (err) {
    showToast('PNG를 만들지 못했어요. 다시 한 번 눌러 주세요');
  }
}

// ----- 버튼 동작 -----
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'copy') {
    const ok = await copyText(current.askText);
    showToast(ok ? '전화 문장을 복사했어요' : '복사가 막혔어요. 아래 문장을 길게 눌러 직접 복사해 주세요');
  } else if (action === 'ics') {
    downloadIcs();
  } else if (action === 'png') {
    downloadPng();
  } else if (action === 'link') {
    const url = `${PAGE_URL}?${queryFromProfile(current.profile)}`;
    const ok = await copyText(url);
    showToast(ok ? '이 검진표 주소를 복사했어요' : '주소 복사가 막혔어요');
  }
});

// ----- 시작 -----
syncControls();
bindAiReloadStatus();
if (rules) render({ animate: true });
