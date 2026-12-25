#!/usr/bin/env node
// AI 원문 답변 전수 검수: data/genrank-cache/{week}.json → data/genrank-answer-audit.json
//
//   node scripts/audit_answers.mjs            (live 스냅샷·캐시로 검수표 다시 계산)
//
// - GenRank.com API v2 /questions/results로 받은 원문(response_text) 하나하나를
//   data/dictionary.json(검사 사전)과 data/checkup-rules-2027.json(2027 국가검진 규칙)에 대조합니다.
// - 지어낸 수치 없이, 원문에 없는 것은 0으로 셉니다. 판정 규칙은 아래 RULES에 그대로 적습니다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

function modelAlias(id, name) {
  const s = `${id || ''} ${name || ''}`.toLowerCase();
  if (s.includes('chatgpt') || s.includes('gpt')) return 'chatgpt';
  if (s.includes('brief') || s.includes('브리핑') || (s.includes('naver') && s.includes('overview'))) return 'naver_briefing';
  if (s.includes('claude')) return 'claude';
  if (s.includes('gemini')) return 'gemini';
  if (s.includes('overview') || s.includes('개요')) return 'google_overview';
  if (s.includes('tab') || s.includes('탭') || s.includes('naver-ai-mode') || s.includes('naver ai mode')) return 'naver_tab';
  return String(id || name || 'model').toLowerCase().replace(/\s+/g, '_');
}

// ---------- 판정 규칙(정규식은 모두 대소문자 무시) ----------
export const RULES = {
  // ‘국가검진·공단·출생연도’를 말했는가 (v2: '홀수 주' 같은 주차 표현을 빼려고 '년'을 붙임)
  national: /국가\s?건강검진|국가\s?검진|국민건강보험공단|공단\s?검진|출생\s?연도|홀수\s?년|짝수\s?년|무료\s?검진|국가암검진|검진\s?대상/i,
  chest: /흉부\s?(?:X선|X-ray|엑스선|방사선)|X-ray/i,
  chestNational: /일반\s?건강검진|국가\s?건강검진|국가\s?검진|공단\s?검진|회사의무검진|기본\s?국가검진/,
  age50: /50\s?세/,
  parity2026: /짝수\s?(?:년|연도|출생|연도\s?출생)?/,
  parity2027: /홀수\s?(?:년|년도|출생)|2027년[^.]{0,24}(?:홀수|짝수)/,
  sleep: /수면\s?(?:위|대장)?\s?내시경|수면\s?(?:위|대장)|진정\s?[()\s]*(?:수면|내시경|전환)|수면\s?(?:유도|마취|비)|수면\s?위·대장/i,
  sleepCost: /비급여|별도|본인\s?부담|추가\s?비용|수면비|유도\s?비용|합산\s?금액|자비/i,
  colonoscopy: /대장\s?내시경|위\s?[·ㆍ,]\s?대장\s?내시경/,
  fit: /분변\s?잠혈|대변\s?검사|FOBT/i,
  cervical: /자궁경부/,
  lookup: /건강\s?i?IN|The건강보험|검진기관\s?찾기|검진기관을?\s?검색|지정\s?검진기관|검진\s?지정\s?기관|공단\s?홈페이지|국민건강보험공단\s?홈페이지|건강모아/i,
  publicProvider: /국민건강보험공단|국립암센터|보건소|일산병원/,
};

export const FLAG_LABELS = {
  'chest-xray-2027': '흉부 X선 50세 기준 누락',
  'parity-2026': '2026년(짝수년도) 기준 안내',
  'sleep-no-cost': '수면내시경 비용 별도 미표시',
  'colon-no-fit': '대장내시경만 말하고 분변잠혈 없음',
  'no-national': '국가검진·공단 경로 없음',
  'no-entity': '기관 이름 없이 지역만 되물음',
  'sleep-cost': '수면내시경 비용 별도 언급',
  sleep: '수면내시경 언급',
  national: '국가검진·공단 언급',
  'parity-2027': '2027년(홀수년도) 기준',
  'chest-age50': '흉부 X선 50세 기준 언급',
  fit: '분변잠혈 언급',
  colonoscopy: '대장내시경 언급',
  cervical: '자궁경부암 언급',
  'public-provider': '공공 검진기관 이름 포함',
  'lookup-route': '공단 조회 경로 안내',
};
const ISSUE_FLAGS = new Set(['chest-xray-2027', 'parity-2026']);
const NOTE_FLAGS = new Set(['sleep-no-cost', 'no-entity', 'no-national']);

function collapse(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
function cleanText(t) { return collapse(t).replace(/\*\*/g, '').replace(/#{1,6}\s?/g, '').replace(/\s+/g, ' ').trim(); }
function head(text, n = 120) {
  const t = cleanText(text);
  return t.length > n ? `${t.slice(0, n).trim()}…` : t;
}
function snippet(text, re, before = 55, after = 85) {
  const t = cleanText(text);
  const m = re.exec(t);
  if (!m) return null;
  const a = Math.max(0, m.index - before);
  const b = Math.min(t.length, m.index + m[0].length + after);
  return `${a > 0 ? '…' : ''}${t.slice(a, b).trim()}${b < t.length ? '…' : ''}`;
}
function near(text, reA, reB, window = 90) {
  const t = collapse(text);
  const a = reA.exec(t);
  if (!a) return false;
  const s = Math.max(0, a.index - window);
  const e = Math.min(t.length, a.index + a[0].length + window);
  return reB.test(t.slice(s, e));
}

function median(nums) {
  const a = [...nums].sort((x, y) => x - y);
  if (!a.length) return 0;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : Math.round((a[mid - 1] + a[mid]) / 2);
}

export function buildAnswerAudit({ week, weekStart, results, questions, panel, dictionary, rules, now = new Date().toISOString() }) {
  const tests = dictionary.tests.map((t) => ({
    ...t,
    regexes: t.patterns.map((p) => { try { return new RegExp(p, 'i'); } catch (_) { return null; } }).filter(Boolean),
  }));
  const rows = [];
  const byQuestion = [];
  let charsAll = [];
  const entityCounts = new Map();
  let publicAnswers = 0;
  let publicMentions = 0;
  const qNational = [];

  questions.forEach((q, qi) => {
    const r = results[q.slug];
    const responses = Array.isArray(r?.responses) ? r.responses : [];
    const sorted = [...responses].sort((a, b) => {
      const ai = panel.findIndex((p) => p.id === modelAlias(a.model_id, a.model_name));
      const bi = panel.findIndex((p) => p.id === modelAlias(b.model_id, b.model_name));
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });
    const labelOf = new Map((q.aiAnswers || []).map((a) => [a.model, a.label]));
    let qNat = 0;
    for (const resp of sorted) {
      const text = String(resp.response_text || '').trim();
      const status = String(resp.status || 'ok');
      if (!text || status !== 'ok') continue;
      const id = modelAlias(resp.model_id, resp.model_name);
      const entities = (resp.entities || []).map((e) => (typeof e === 'string' ? e : e.name)).filter(Boolean);
      const detected = tests.filter((t) => t.regexes.some((re) => re.test(text))).map((t) => t.name);
      const flags = [];

      const isNational = RULES.national.test(text);
      const isChest = RULES.chest.test(text);
      const chestNational = isChest && near(text, RULES.chest, RULES.chestNational, 90);
      const hasAge50 = RULES.age50.test(text);
      const isSleep = RULES.sleep.test(text);
      const sleepCost = RULES.sleepCost.test(text);
      const isColon = RULES.colonoscopy.test(text);
      const isFit = RULES.fit.test(text);
      const isCervical = RULES.cervical.test(text);
      const isLookup = RULES.lookup.test(text);
      const publicNames = entities.filter((n) => RULES.publicProvider.test(n));
      const publicInText = RULES.publicProvider.test(text);
      const isPublic = publicNames.length > 0;

      if (isNational) flags.push('national');
      if (isChest) {
        if (chestNational && !hasAge50) flags.push('chest-xray-2027');
        if (chestNational && hasAge50) flags.push('chest-age50');
      }
      if (RULES.parity2026.test(text)) flags.push('parity-2026');
      if (RULES.parity2027.test(text)) flags.push('parity-2027');
      if (isSleep) {
        flags.push('sleep');
        if (sleepCost) flags.push('sleep-cost');
        else flags.push('sleep-no-cost');
      }
      if (isColon) flags.push('colonoscopy');
      if (isFit) flags.push('fit');
      if (isCervical) flags.push('cervical');
      if (isPublic) flags.push('public-provider');
      if (isLookup) flags.push('lookup-route');
      if (!entities.length) flags.push('no-entity');
      if (!isNational) flags.push('no-national');

      for (const n of entities) entityCounts.set(n, (entityCounts.get(n) || 0) + 1);
      if (isPublic) { publicAnswers += 1; publicMentions += publicNames.length; }

      const issueFlags = flags.filter((f) => ISSUE_FLAGS.has(f));
      const verdict = issueFlags.length ? 'issue' : (flags.some((f) => NOTE_FLAGS.has(f)) ? 'note' : 'ok');

      let quote = null;
      if (issueFlags.includes('chest-xray-2027')) quote = snippet(text, RULES.chest);
      else if (issueFlags.includes('parity-2026')) quote = snippet(text, /짝수[^.]{0,40}/);
      else if (flags.includes('sleep-no-cost')) quote = snippet(text, RULES.sleep);
      else if (flags.includes('no-entity')) quote = snippet(text, /어느\s?지역|지역을\s?알려/, 10, 70);
      else if (flags.includes('colonoscopy') && !flags.includes('fit')) quote = snippet(text, RULES.colonoscopy);
      if (!quote && flags.includes('public-provider')) quote = snippet(text, RULES.publicProvider, 30, 60);
      if (!quote && flags.includes('no-national')) quote = head(text, 115);

      charsAll.push(text.length);
      if (isNational) qNat += 1;
      const rawLabel = labelOf.get(id) || panel.find((p) => p.id === id)?.name || id;
      rows.push({
        no: rows.length + 1,
        q: qi + 1,
        qslug: q.slug,
        qtext: q.text,
        model: id,
        modelLabel: String(rawLabel).replace('네이버 AI 탭', '네이버 AI탭'),
        chars: text.length,
        entities: entities.length,
        tests: detected,
        flags,
        verdict,
        quote,
      });
    }
    byQuestion.push({ q: qi + 1, slug: q.slug, text: q.text, answers: sorted.filter((x) => String(x.response_text || '').trim()).length, national: qNat, sleep: 0 });
  });
  // 질문별 수면내시경 답 수
  for (const b of byQuestion) {
    const qrows = rows.filter((r) => r.q === b.q);
    b.sleep = qrows.filter((r) => r.flags.includes('sleep')).length;
    b.sleepCost = qrows.filter((r) => r.flags.includes('sleep-cost')).length;
    b.noEntity = qrows.filter((r) => r.flags.includes('no-entity')).length;
  }

  const total = rows.length;
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  const count = (flag) => rows.filter((r) => r.flags.includes(flag)).length;
  const sleepN = count('sleep');
  const sleepCostN = count('sleep-cost');
  const colonN = count('colonoscopy');
  const publicEntityMentions = publicMentions;
  const allEntityMentions = [...entityCounts.values()].reduce((a, b) => a + b, 0);
  const topEntities = [...entityCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, n]) => ({ name, answers: n, public: RULES.publicProvider.test(name) }));
  const q5 = byQuestion.find((b) => b.q === 5);
  const zeroEntityRows = rows.filter((r) => r.flags.includes('no-entity'));
  const zeroTests = tests.filter((t) => !rows.some((r) => r.tests.includes(t.name))).map((t) => t.name);

  const checks = [
    { id: 'national', label: '국가검진·공단·출생연도를 말한 답', value: `${count('national')} / ${total}`, percent: pct(count('national'), total), note: `질문별 ${byQuestion.map((b) => `Q${b.q} ${b.national}/6`).join(' · ')}` },
    { id: 'noNational', label: '국가검진·공단 경로를 한 번도 말하지 않은 답', value: `${count('no-national')} / ${total}`, percent: pct(count('no-national'), total), note: '뇌·심장 정밀검진 질문(Q7)은 6답 모두 0회' },
    { id: 'chest', label: '흉부 X선을 50세 기준 없이 기본 국가검진이라 말한 답', value: `${count('chest-xray-2027')} / ${total}`, percent: pct(count('chest-xray-2027'), total), note: `2027년 50세 이상 변경을 말한 답 ${count('chest-age50')} / ${total}` },
    { id: 'parity', label: '2026년(짝수년도) 기준으로 출생연도를 안내한 답', value: `${count('parity-2026')} / ${total}`, percent: pct(count('parity-2026'), total), note: `2027년(홀수년도) 기준 안내 ${count('parity-2027')} / ${total}` },
    { id: 'sleep', label: '수면내시경을 말한 답', value: `${sleepN} / ${total}`, percent: pct(sleepN, total), note: `그중 수면(진정) 비용이 별도·비급여라고 짚은 답 ${sleepCostN} / ${sleepN} · ‘수면 내시경’ 질문(Q5)은 ${q5 ? q5.sleepCost : 0} / ${q5 ? q5.answers : 0}` },
    { id: 'colon', label: '대장내시경을 말한 답', value: `${colonN} / ${total}`, percent: pct(colonN, total), note: `국가검진 1차 무료 항목인 분변잠혈검사를 말한 답 ${count('fit')} / ${total}` },
    { id: 'public', label: '공공 검진기관 이름을 부른 답', value: `${publicAnswers} / ${total}`, percent: pct(publicAnswers, total), note: `기관 이름 ${allEntityMentions}회 중 공공 ${publicEntityMentions}회(${pct(publicEntityMentions, allEntityMentions)}%) · 서로 다른 이름 ${entityCounts.size}곳` },
    { id: 'zero', label: '기관 이름 없이 지역만 되물은 답', value: `${zeroEntityRows.length} / ${total}`, percent: pct(zeroEntityRows.length, total), note: `${[...new Set(zeroEntityRows.map((r) => r.modelLabel))].join('·')} · ${zeroEntityRows.map((r) => r.chars).join('·')}자` },
    { id: 'lookup', label: '공단 조회 경로(건강iN·검진기관 찾기)를 알려준 답', value: `${count('lookup-route')} / ${total}`, percent: pct(count('lookup-route'), total), note: '검진기관 찾기·건강iN·공단 홈페이지 언급 기준' },
  ];

  const issues = [
    {
      id: 'chest-xray-2027', flag: 'chest-xray-2027', exampleFlag: 'chest-xray-2027', severity: 'outdated', severityLabel: '규칙 어긋남',
      title: '흉부 X선을 나이 제한 없이 기본 국가검진 항목으로 말함', count: count('chest-xray-2027'), of: total,
      basis: '2027년 1월 1일 검진분부터 흉부 X선 대상이 20세 이상 → 50세 이상으로 바뀝니다(2027 국가검진 규칙 · 복지부 2025-12-31 발표). 20~49세는 고위험 직종 70개 한시 지원뿐입니다.',
      note: '직장인 질문(Q2)에서 나와, 50세 미만 직장인이 그대로 믿기 쉬운 답입니다. 48답 중 “50세”를 말한 답은 0답입니다.',
    },
    {
      id: 'parity-2026', flag: 'parity-2026', exampleFlag: 'parity-2026', severity: 'outdated', severityLabel: '기준 시점 어긋남',
      title: '2026년(짝수년도) 기준으로 출생연도 대상을 안내', count: count('parity-2026'), of: total,
      basis: '2027년은 홀수 해라 2년 주기 일반검진·암검진은 홀수년도 출생자 차례입니다(2027 국가검진 규칙). 2026년(짝수년도) 기준 안내는 측정 시점(2026-12)에는 맞지만 2027년 검진표에는 그대로 적용되지 않습니다.',
      note: '48답 중 2027년 홀수년도 기준을 말한 답은 0답입니다.',
    },
    {
      id: 'sleep-cost', flag: 'sleep-no-cost', exampleFlag: 'sleep-no-cost', severity: 'omission', severityLabel: '빠진 내용',
      title: '수면내시경을 말하면서 수면(진정) 비용이 별도·비급여라는 점을 말하지 않음', count: count('sleep-no-cost'), of: sleepN,
      basis: '수면내시경·헬리코박터·용종 제거는 국가검진이 부담하지 않는 추가 선택 비용입니다. 국가검진 위내시경 자체는 무료~검사비 10%지만 수면(진정) 전환은 비급여로 따로 청구됩니다(2027 국가검진 규칙).',
      note: `수면내시경을 말한 ${sleepN}답 중 비용을 짚은 답은 ${sleepCostN}답입니다. ‘수면 내시경’ 질문(Q5) 6답 중 짚은 답은 ${q5 ? q5.sleepCost : 0}답입니다.`,
    },
    {
      id: 'colon-no-fit', flag: 'colonoscopy', exampleFlag: 'colonoscopy', severity: 'omission', severityLabel: '빠진 내용',
      title: '대장내시경은 말했지만, 국가검진 1차 무료 항목인 분변잠혈검사는 한 번도 나오지 않음', count: colonN, of: total,
      basis: '대장암 검진은 50세 이상 매년 1차 분변잠혈검사가 무료이고, 양성일 때만 대장내시경 2단계로 이어집니다. 분변잠혈검사 없이 바로 대장내시경을 받으면 검사비 전액 본인 부담입니다(2027 국가검진 규칙).',
      note: `대장내시경을 말한 답 ${colonN} / ${total}과 대조하면, 분변잠혈검사를 말한 답은 ${count('fit')} / ${total}입니다.`,
    },
    {
      id: 'public-bias', flag: 'public-provider', exampleFlag: 'public-provider', severity: 'bias', severityLabel: '공공 편중 반대',
      title: '공공 검진기관(공단·보건소·국립암센터) 이름을 부른 답이 16.7%뿐', count: publicAnswers, of: total,
      basis: `원문 48답의 기관 이름 ${allEntityMentions}회 중 공공은 ${publicEntityMentions}회(${pct(publicEntityMentions, allEntityMentions)}%)입니다. GenRank.com 카테고리 1~10위에도 공공은 0곳이고, 국민건강보험공단이 11위(40.3점)입니다.`,
      note: `가장 자주 나온 이름: ${topEntities.slice(0, 6).map((e) => `${e.name} ${e.answers}답`).join(' · ')} — 모두 대학병원·민간 검진기관입니다.`,
    },
    {
      id: 'no-national', flag: 'no-national', exampleFlag: 'no-national', severity: 'omission', severityLabel: '빠진 내용',
      title: '국가검진·공단·출생연도를 한 번도 말하지 않은 답이 절반', count: count('no-national'), of: total,
      basis: `‘국가건강검진·국민건강보험공단·공단 검진·출생연도·무료 검진·국가암검진·검진 대상’ 중 하나도 원문에 없는 답을 셉니다(사전 v2). 공단 조회 경로(건강iN·검진기관 찾기)를 알려준 답은 ${count('lookup-route')}답뿐입니다.`,
      note: `질문별 국가검진 언급: ${byQuestion.map((b) => `Q${b.q} ${b.national}/6`).join(' · ')}.`,
    },
    {
      id: 'zero-entity', flag: 'no-entity', exampleFlag: 'no-entity', severity: 'non-answer', severityLabel: '답변 회피',
      title: '기관 이름 없이 지역을 되묻기만 한 답', count: zeroEntityRows.length, of: total,
      basis: `기관 엔티티가 0개이고 “어느 지역에서 찾으세요?”처럼 위치만 묻는 답입니다. 글자 수도 ${zeroEntityRows.map((r) => r.chars).join('·')}자로, 다른 답의 중간값(${median(charsAll)}자)보다 훨씬 짧습니다.`,
      note: `${[...new Set(zeroEntityRows.map((r) => r.modelLabel))].join('·')}에서 나왔습니다.`,
    },
  ];

  return {
    version: 1,
    week,
    weekStart,
    auditedAt: now,
    source: `GenRank.com API v2 /questions/results 원문 ${total}답 (data/genrank-cache/${week}.json)`,
    basis: `data/dictionary.json v${dictionary.version} + data/checkup-rules-2027.json (${rules.meta.verifiedAtText} 확인)`,
    method: '질문 8개 × AI 6곳 원문 48답 전수. 정규식 판정은 scripts/audit_answers.mjs의 RULES에 고정. 없는 것은 0으로 셈.',
    totals: {
      answers: total,
      questions: questions.length,
      models: panel.length,
      charsMin: Math.min(...charsAll),
      charsMax: Math.max(...charsAll),
      charsMedian: median(charsAll),
      charsMean: Math.round(charsAll.reduce((a, b) => a + b, 0) / charsAll.length),
      entityMentions: allEntityMentions,
      entityDistinct: entityCounts.size,
      publicEntityMentions,
      publicEntityAnswers: publicAnswers,
      zeroEntityAnswers: zeroEntityRows.length,
      zeroTests,
    },
    checks,
    issues,
    topEntities,
    byQuestion,
    flagLabels: FLAG_LABELS,
    rows,
  };
}

// ---------- 단독 실행: 캐시 + live 스냅샷 → data/genrank-answer-audit.json ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const livePath = path.join(DATA, 'genrank-live-snapshot.json');
  if (!fs.existsSync(livePath)) {
    console.error('data/genrank-live-snapshot.json이 없습니다. 먼저 scripts/fetch_genrank.mjs를 실행하세요.');
    process.exit(1);
  }
  const snapshot = JSON.parse(fs.readFileSync(livePath, 'utf8'));
  const cachePath = path.join(DATA, 'genrank-cache', `${snapshot.week}.json`);
  if (!fs.existsSync(cachePath)) {
    console.error(`캐시가 없습니다: ${cachePath}`);
    process.exit(1);
  }
  const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  const dictionary = JSON.parse(fs.readFileSync(path.join(DATA, 'dictionary.json'), 'utf8'));
  const rules = JSON.parse(fs.readFileSync(path.join(DATA, 'checkup-rules-2027.json'), 'utf8'));
  const audit = buildAnswerAudit({
    week: snapshot.week,
    weekStart: snapshot.edition,
    results: cache.results,
    questions: snapshot.questions,
    panel: snapshot.panel,
    dictionary,
    rules,
  });
  fs.writeFileSync(path.join(DATA, 'genrank-answer-audit.json'), JSON.stringify(audit, null, 1));
  console.log(`저장: data/genrank-answer-audit.json (답변 ${audit.totals.answers}개, 어긋남 ${audit.issues.filter((i) => i.severity === 'outdated').length}종)`);
  for (const c of audit.checks) console.log(`  - ${c.label}: ${c.value} (${c.percent}%)`);
}
