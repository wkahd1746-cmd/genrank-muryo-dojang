// 서버(빌드)와 브라우저가 함께 쓰는 검진표 결과 HTML 렌더러
// DOM에 의존하지 않는 순수 문자열 함수만 둡니다.

export const STAMP_TEXT = {
  free: '무료',
  conditional: '무료*',
  partial: '10%',
  check: '확인',
};

export const STAMP_ARIA = {
  free: '무료 도장 — 국가가 전액 부담해 본인부담 없음',
  conditional: '조건부 무료 — 건강보험료 하위 50% 이하이거나 의료급여이면 무료, 상위 50%이면 검사비 10% 부담',
  partial: '검사비 10% 부담 — 건강보험료 상위 50%',
  check: '확인 필요 — 고위험군 여부 또는 공단 지정 연도라서 검진대상 조회가 필요함',
};

export function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowHint(entry, result) {
  const { item, status } = entry;
  const e = item.eligibility || {};
  if (e.requires === 'liverHighRisk') {
    return result.profile.liverHighRisk
      ? '간암 고위험군으로 표시 · 6개월마다 간초음파·알파태아단백'
      : '간암 고위험군(간경변증·B형간염 항원 양성·C형간염 항체 양성 등)이면 무료 대상';
  }
  if (e.requires === 'lungHighRisk') {
    return result.profile.lungHighRisk
      ? '폐암 고위험군으로 표시 · 2년마다 저선량 흉부 CT'
      : '폐암 고위험군(30갑년 이상 흡연, 54~74세)이면 무료 대상';
  }
  if (status === 'conditional' || status === 'partial') {
    return '건보료 하위 50%·의료급여면 무료 · 상위 50%는 검사비 10%';
  }
  if (status === 'check') {
    if (item.program === 'life') return '66~69세 또는 70~79세 구간에서 1회 · 공단 지정 연도 확인';
    return '35세부터 10년 구간에서 1회 · 올해 대상인지는 공단 조회로 확인';
  }
  if (item.cost === 'income') {
    return '의료급여·건보료 하위 50% 본인부담 없음 · 상위 50%는 검사비 10%';
  }
  return '';
}

// GenRank.com 세부 페이지 링크(질문·측정 주) + 측정 주 표기
export function renderGenrankLinks(alert, week) {
  const links = (alert?.links || []).filter((l) => l && l.href);
  if (!links.length) return '';
  const one = (l) => `<a class="gr-ref" data-genrank-link="${esc(l.kind || 'question')}" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label || 'GenRank.com')}${l.kind === 'week' ? '' : ' 원문'} <span aria-hidden="true">↗</span></a>`;
  // 주차 링크(…주차 ↗)가 이미 있으면 측정 주 표기를 한 번 더 붙이지 않습니다.
  const hasWeekLink = links.some((l) => l.kind === 'week');
  let body;
  if (links.length === 1) {
    const l = links[0];
    body = `<span class="gr-src">GenRank.com</span> ${one(l)}`;
  } else {
    body = `<span class="gr-src">GenRank.com</span> ${links.map(one).join('<span class="gr-sep" aria-hidden="true">·</span>')}`;
  }
  return `<span class="gr-links">${body}${hasWeekLink ? '' : ` <span class="gr-week">${esc(week || '')}주</span>`}</span>`;
}

function renderRowAi(alert, week) {
  if (!alert) return '';
  const links = renderGenrankLinks(alert, week);
  return `
            <p class="row-ai" data-ai-alert="1" data-tone="${esc(alert.tone || 'warn')}">
              <span class="ai-tag">${esc(alert.tag || 'AI 주의')}</span>
              <span class="ai-short">${esc(alert.short)}</span>
              ${links}
            </p>`;
}

function quickActionsHtml() {
  return `
      <div class="quick-actions" role="group" aria-label="지금 바로 할 일">
        <button class="qa-btn qa-solid" type="button" data-action="copy">전화 문장 복사</button>
        <button class="qa-btn" type="button" data-action="png">검진표 PNG</button>
        <button class="qa-btn" type="button" data-action="ics">캘린더 .ics</button>
      </div>`;
}

function revisitHtml(revisit) {
  if (!revisit) return '';
  return `
    <aside class="revisit" aria-label="다시 찾아올 때">
      <p class="revisit-k">다시 찾아올 때</p>
      <p class="revisit-h">${esc(revisit.heading)}</p>
      <ul>${(revisit.lines || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    </aside>`;
}

export function renderResult(result, opts = {}) {
  const prefix = opts.prefix || '';
  const interactive = opts.interactive !== false;
  const p = result.profile;
  const counts = result.counts;
  const ai = result.ai || null;
  const aiEnabled = Boolean(ai && ai.enabled);
  const aiWeek = aiEnabled ? ai.week : '';

  const countBits = [`<strong>무료 도장 ${counts.free}개</strong>`];
  if (counts.conditional) countBits.push(`조건부 무료 ${counts.conditional}개`);
  if (counts.partial) countBits.push(`10% 부담 ${counts.partial}개`);
  if (counts.check) countBits.push(`확인 필요 ${counts.check}개`);
  let countHtml = countBits.join(' <span class="dot">·</span> ');
  if (aiEnabled) countHtml += ` <span class="dot">·</span> <span class="ai-total" data-ai-count="${ai.count}">AI 주의 ${ai.count}건</span>`;

  const statusAlertsHtml = aiEnabled && Array.isArray(ai.statusAlerts)
    ? ai.statusAlerts.map((a) => `
      <p class="status-ai" data-ai-alert="1" data-tone="${esc(a.tone || 'warn')}" title="${esc(a.detail || a.short)}">
        <span class="ai-tag">${esc(a.tag || 'AI 주의')}</span>
        <span class="ai-short">${esc(a.short)}</span>
        ${renderGenrankLinks(a, aiWeek)}
      </p>`).join('')
    : '';

  let listHtml = '';
  if (result.items.length === 0) {
    let emptyTitle = '';
    let emptyText = '';
    if (result.generalStatus === 'under20') {
      emptyTitle = `${result.nextYear}년부터 국가검진이 시작돼요`;
      emptyText = `2027년에는 만 ${result.age}세라 국가 일반건강검진 대상이 아니에요. 20세가 되는 ${result.nextYear}년에 일반검진과 성·연령별 검사가 시작됩니다.`;
    } else if (result.generalStatus === 'age65') {
      emptyTitle = '65세는 지자체 노인 일반건강진단 대상이에요';
      emptyText = `국가 일반검진에서는 빠지고 노인복지법에 따른 지자체 일반건강진단을 받습니다. ${result.nextYear}년 만 66세에는 의료급여 생애전환기검진 대상이 됩니다.`;
    } else {
      emptyTitle = `다음 차례는 ${result.nextYear}년`;
      emptyText = `2027년은 정기 국가검진 차례가 아니에요. ${p.birthYear}년생은 ${result.nextYear}년에 일반건강검진 대상이 됩니다. 2026년 검진을 못 받았다면 공단에 전년도 미수검자 추가신청을 확인해 보세요.`;
    }
    listHtml = `
      <div class="empty">
        <span class="empty-seal" aria-hidden="true">${esc(String(result.nextYear || '—'))}</span>
        <p class="empty-title">${esc(emptyTitle)}</p>
        <p class="empty-text">${esc(emptyText)}</p>
        ${interactive ? '<button class="btn btn-line btn-small" type="button" data-action="ics">다음 차례 캘린더에 저장 (.ics)</button>' : ''}
      </div>`;
  } else {
    listHtml = '<ol class="stamp-list">' + result.items.map((entry, i) => {
      const { item, status } = entry;
      const hint = rowHint(entry, result);
      const meta = `${item.ageRule} · ${item.sheetTest || item.test}`;
      const alert = entry.ai || (aiEnabled ? ai.byRule?.[item.slug] : null);
      const aiHtml = renderRowAi(alert, aiWeek);
      return `
        <li class="stamp-row" data-status="${status}" data-slug="${esc(item.slug)}">
          <span class="row-no" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
          <div class="row-main">
            <h3 class="row-name"><a href="${prefix}test/${encodeURIComponent(item.slug)}/">${esc(item.name)}</a></h3>
            <p class="row-meta">${esc(meta)}</p>
            ${hint ? `<p class="row-hint">${esc(hint)}</p>` : ''}${aiHtml}
          </div>
          <span class="stamp stamp--${status}${opts.animate ? ' is-anim' : ''}" style="--i:${i}" role="img" aria-label="${esc(STAMP_ARIA[status])}">${STAMP_TEXT[status]}</span>
        </li>`;
    }).join('') + '</ol>';
  }

  const notes = result.notes.length
    ? `<details class="more-notes"><summary>확인할 점 ${result.notes.length}가지 펼치기 <span>흉부 X선 50세 이상·본인부담 기준 등</span></summary><ul class="notes">${result.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`
    : '';

  let tweaks = '';
  if (interactive) {
    const hasIncome = result.items.some((r) => r.item.cost === 'income');
    const showLow50 = p.aid === 'h' && hasIncome;
    const showLiver = result.age >= 40;
    const showLung = result.age >= 54 && result.age <= 74 && (result.age - 54) % 2 === 0;
    if (showLow50 || showLiver || showLung) {
      const parts = [];
      if (showLow50) {
        const opts2 = [
          ['unknown', '모름'],
          ['yes', '하위 50% 이하'],
          ['no', '상위 50%'],
        ];
        parts.push(`
          <div class="tweak-row">
            <span class="tweak-label">건강보험료가 하위 50% 이하인가요?</span>
            <div class="seg seg--small" role="group" aria-label="건강보험료 하위 50% 여부">
              ${opts2.map(([v, label]) => `<button type="button" data-low="${v}" aria-pressed="${p.low50 === v}">${label}</button>`).join('')}
            </div>
          </div>`);
      }
      if (showLiver) {
        parts.push(`
          <label class="tweak-check">
            <input type="checkbox" data-flag="liverHighRisk" ${p.liverHighRisk ? 'checked' : ''}>
            <span>간암 고위험군이에요 <small>간경변증, B형간염 항원 양성, C형간염 항체 양성, 만성 간질환 등</small></span>
          </label>`);
      }
      if (showLung) {
        parts.push(`
          <label class="tweak-check">
            <input type="checkbox" data-flag="lungHighRisk" ${p.lungHighRisk ? 'checked' : ''}>
            <span>폐암 고위험군이에요 <small>30갑년 이상 흡연력 확인, 54~74세</small></span>
          </label>`);
      }
      tweaks = `<div class="tweaks"><p class="tweaks-title">해당하면 도장이 더 찍혀요</p>${parts.join('')}</div>`;
    }
  }

  return `
    <div class="result-top">
      <p class="result-profile">${esc(result.profileText)}</p>
      <p class="result-status">${esc(result.statusHeadline)}</p>
      <p class="result-count">${countHtml}</p>
      ${statusAlertsHtml}
    </div>
    ${interactive ? quickActionsHtml() : ''}
    ${listHtml}
    ${tweaks}
    ${notes}
    ${revisitHtml(ai?.revisit)}
  `;
}
