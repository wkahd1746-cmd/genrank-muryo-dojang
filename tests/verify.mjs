// 로컬 검증: node tests/verify.mjs
// 브라우저 없이 규칙·엔진·스냅샷·빌드 결과(HTML·메타·링크·키 노출)를 확인합니다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeCheckup, buildIcs, normalizeProfile, profileKey } from '../src/engine.js';
import { createAiContext, attachAi } from '../src/ai-alerts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/checkup-rules-2027.json'), 'utf8'));
const pub = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/genrank-public-snapshot.json'), 'utf8'));
const livePath = path.join(ROOT, 'data/genrank-live-snapshot.json');
const snap = fs.existsSync(livePath) ? JSON.parse(fs.readFileSync(livePath, 'utf8')) : pub;

let pass = 0;
let fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`FAIL ${name}${extra ? ' — ' + extra : ''}`); }
}
function run(profile) {
  return computeCheckup(rules, profile);
}
function statusOf(result, slug) {
  const hit = result.items.find((x) => x.item.slug === slug);
  return hit ? hit.status : null;
}

// ---------- 규칙 데이터 ----------
ok('rules: 2027년', rules.meta.year === 2027);
ok('rules: 홀수년도 출생 대상', rules.meta.targetParity === 'odd');
ok('rules: 항목 26개', rules.items.length === 26, String(rules.items.length));
ok('rules: 항목 slug 중복 없음', new Set(rules.items.map((i) => i.slug)).size === rules.items.length);
ok('rules: 모든 항목에 출처 ID가 있고 실재함', rules.items.every((i) => Array.isArray(i.sourceIds) && i.sourceIds.length > 0 && i.sourceIds.every((id) => rules.meta.sources.some((s) => s.id === id))));
ok('rules: 모든 출처에 URL·확인일', rules.meta.sources.every((s) => /^https:\/\//.test(s.url) && s.checkedAt === '2026-12-24'));
ok('rules: 2027 흉부 X선 50세 이상', rules.items.find((i) => i.slug === '국가-흉부방사선검사').eligibility.minAge === 50);
ok('rules: 흉부 X선 개편 출처 포함', rules.meta.changes2027.some((s) => s.includes('흉부방사선')) && rules.meta.sources.some((s) => s.id === 'S9') && rules.meta.sources.some((s) => s.id === 'S10'));
ok('rules: 골밀도 54·60·66 여성', JSON.stringify(rules.items.find((i) => i.slug === '국가-골밀도검사').eligibility) === JSON.stringify({ sex: 'female', ages: [54, 60, 66] }));
ok('rules: 위암 40+ 2년, 대장 50+ 매년', rules.items.find((i) => i.slug === '국가-위암검진').eligibility.minAge === 40 && rules.items.find((i) => i.slug === '국가-대장암검진').eligibility.everyYear === true);
ok('rules: 대장·자궁경부는 free, 위·유방·간·폐는 income', ['국가-대장암검진', '국가-자궁경부암검진'].every((s) => rules.items.find((i) => i.slug === s).cost === 'free') && ['국가-위암검진', '국가-유방암검진', '국가-간암검진', '국가-폐암검진'].every((s) => rules.items.find((i) => i.slug === s).cost === 'income'));

// ---------- 엔진 ----------
{
  const r = run({ birthYear: 1999, sex: 'f', aid: 'h' });
  ok('1999 여 건강보험: 무료 4개', r.counts.free === 4 && r.counts.conditional === 0 && r.counts.check === 0, JSON.stringify(r.counts));
  ok('1999 여: 일반검진 공통·우울증·조기정신증·자궁경부암', ['국가-일반검진-공통', '국가-우울증검사', '국가-조기정신증검사', '국가-자궁경부암검진'].every((s) => statusOf(r, s) === 'free'));
  ok('1999 여: 유방암·폐암 없음, 50세 미만 흉부 X선 없음', !statusOf(r, '국가-유방암검진') && !statusOf(r, '국가-폐암검진') && !statusOf(r, '국가-흉부방사선검사'));
  ok('1999 여: askText에 자궁경부암', r.askText.includes('자궁경부암') && r.askText.includes('일반검진 공통'));
  ok('1999 여: ics 2027 시작·마감', r.icsEvents.length === 2 && r.icsEvents[0].start.startsWith('2027-01-04') && r.icsEvents[1].start.startsWith('2027-11-15'));
  const ics = buildIcs(r);
  ok('ics 형식', ics.startsWith('BEGIN:VCALENDAR') && ics.includes('DTSTART;TZID=Asia/Seoul:20270104T090000') && ics.trim().endsWith('END:VCALENDAR'));
}
{
  const r = run({ birthYear: 1998, sex: 'f', aid: 'h' });
  ok('1998 여 건강보험: 2027 차례 아님, 다음 2028', r.items.length === 0 && r.nextYear === 2028 && r.statusHeadline.includes('2028'));
  ok('1998 여: ics는 2028년 일정', r.icsEvents.length === 1 && r.icsEvents[0].start.startsWith('2028-01-04'));
}
{
  const r = run({ birthYear: 1987, sex: 'f', aid: 'h' });
  ok('1987 여: free 6, cond 2, check 2', r.counts.free === 6 && r.counts.conditional === 2 && r.counts.check === 2, JSON.stringify(r.counts));
  ok('1987 여: 위암·유방 conditional, 자궁경부 free', statusOf(r, '국가-위암검진') === 'conditional' && statusOf(r, '국가-유방암검진') === 'conditional' && statusOf(r, '국가-자궁경부암검진') === 'free');
  const no = run({ birthYear: 1987, sex: 'f', aid: 'h', low50: 'no' });
  ok('1987 여 상위 50%: 위암·유방 partial 2', no.counts.partial === 2 && statusOf(no, '국가-위암검진') === 'partial' && statusOf(no, '국가-유방암검진') === 'partial');
  const yes = run({ birthYear: 1987, sex: 'f', aid: 'h', low50: 'yes' });
  ok('1987 여 하위 50%: free 8', yes.counts.free === 8 && statusOf(yes, '국가-위암검진') === 'free' && statusOf(yes, '국가-유방암검진') === 'free');
  const m = run({ birthYear: 1987, sex: 'm', aid: 'h' });
  ok('1987 남: 유방·자궁경부 없음, 콜레스테롤 있음', !statusOf(m, '국가-유방암검진') && !statusOf(m, '국가-자궁경부암검진') && statusOf(m, '국가-이상지질혈증검사') === 'free');
  ok('1987 남: 간암 check', statusOf(m, '국가-간암검진') === 'check');
  const ml = run({ birthYear: 1987, sex: 'm', aid: 'h', liverHighRisk: true });
  ok('1987 남 간암 고위험군: check → conditional', statusOf(ml, '국가-간암검진') === 'conditional');
  ok('1987 남 간암 고위험군+하위 50%: free', statusOf(run({ birthYear: 1987, sex: 'm', aid: 'h', low50: 'yes', liverHighRisk: true }), '국가-간암검진') === 'free');
}
{
  const r = run({ birthYear: 1977, sex: 'm', aid: 'h' });
  ok('1977 남 50세: 흉부 X선·대장암 free', statusOf(r, '국가-흉부방사선검사') === 'free' && statusOf(r, '국가-대장암검진') === 'free');
  ok('1977 남 50세: 생활습관평가', statusOf(r, '국가-생활습관평가') === 'free');
  ok('1987 남 40세: 흉부 X선 없음(2027 개편)', !statusOf(run({ birthYear: 1987, sex: 'm', aid: 'h' }), '국가-흉부방사선검사'));
}
{
  const r = run({ birthYear: 1971, sex: 'f', aid: 'h' });
  ok('1971 여 56세: C형간염·폐기능·유방·자궁경부·위암·대장암', ['국가-C형간염검사', '국가-폐기능검사', '국가-유방암검진', '국가-자궁경부암검진', '국가-위암검진', '국가-대장암검진'].every((s) => statusOf(r, s) === 'free' || statusOf(r, s) === 'conditional'));
  ok('1971 여 56세: 골밀도 없음(54·60·66)', !statusOf(r, '국가-골밀도검사'));
  ok('1971 여 56세: 폐암 check, 54~74 범위', statusOf(r, '국가-폐암검진') === 'check');
  ok('1971 여 56세: 콜레스테롤 free', statusOf(r, '국가-이상지질혈증검사') === 'free');
}
ok('1967 여 60세: 골밀도', statusOf(run({ birthYear: 1967, sex: 'f', aid: 'h' }), '국가-골밀도검사') === 'free');
ok('1973 여 54세: 골밀도', statusOf(run({ birthYear: 1973, sex: 'f', aid: 'h' }), '국가-골밀도검사') === 'free');
ok('1961 남 66세: 인지기능·노인신체기능·폐기능', ['국가-인지기능장애검사', '국가-노인신체기능검사', '국가-폐기능검사'].every((s) => statusOf(run({ birthYear: 1961, sex: 'm', aid: 'h' }), s) === 'free'));
ok('1961 남 66세: 골밀도 없음', !statusOf(run({ birthYear: 1961, sex: 'm', aid: 'h' }), '국가-골밀도검사'));
ok('1957 남 70세: 생활습관평가·노인신체기능', ['국가-생활습관평가', '국가-노인신체기능검사'].every((s) => statusOf(run({ birthYear: 1957, sex: 'm', aid: 'h' }), s) === 'free'));
ok('2007 여 20세: 자궁경부암·우울증·조기정신증', ['국가-자궁경부암검진', '국가-우울증검사', '국가-조기정신증검사'].every((s) => statusOf(run({ birthYear: 2007, sex: 'f', aid: 'h' }), s) === 'free'));
{
  const r = run({ birthYear: 2008, sex: 'f', aid: 'h' });
  ok('2008 여 19세: 대상 아님, 다음 2028', r.items.length === 0 && r.generalStatus === 'under20' && r.nextYear === 2028);
}
{
  const r = run({ birthYear: 1970, sex: 'f', aid: 'h' });
  ok('1970 여 57세(짝수년생): 일반검진 없음, 대장암만 free', r.counts.free === 1 && statusOf(r, '국가-대장암검진') === 'free' && !statusOf(r, '국가-위암검진') && !statusOf(r, '국가-자궁경부암검진'));
}
{
  const r = run({ birthYear: 1962, sex: 'f', aid: 'm' });
  ok('1962 여 의료급여 65세: 지자체 안내, 다음 2028', r.generalStatus === 'age65' && r.nextYear === 2028 && r.statusHeadline.includes('65세'));
}
{
  const r = run({ birthYear: 1961, sex: 'f', aid: 'm' });
  ok('1961 여 의료급여 66세: 생애전환기 + 암검진 free 9, check 3', r.generalStatus === 'life' && r.counts.free === 9 && r.counts.check === 3, JSON.stringify(r.counts));
  ok('1961 여 의료급여: 위·유방·자궁경부 free, 간암은 고위험군 확인', ['국가-위암검진', '국가-유방암검진', '국가-자궁경부암검진'].every((s) => statusOf(r, s) === 'free') && statusOf(r, '국가-간암검진') === 'check');
  const rHigh = run({ birthYear: 1961, sex: 'f', aid: 'm', liverHighRisk: true });
  ok('1961 여 의료급여 + 간암 고위험군: 간암 free, free 10', statusOf(rHigh, '국가-간암검진') === 'free' && rHigh.counts.free === 10);
  ok('1961 여 의료급여: 생애전환기 공통·골밀도·폐기능·인지·노인', ['의료급여-생애전환기-공통', '의료급여-생애전환기-골밀도', '의료급여-생애전환기-폐기능', '의료급여-생애전환기-인지기능', '의료급여-생애전환기-노인신체기능'].every((s) => statusOf(r, s) === 'free'));
}
ok('1987 여 일반검진: 우울증 check (35세부터 구간 1회)', statusOf(run({ birthYear: 1987, sex: 'f', aid: 'h' }), '국가-우울증검사') === 'check');
ok('1992 여 35세: 우울증 check', statusOf(run({ birthYear: 1992, sex: 'f', aid: 'h' }), '국가-우울증검사') === null); // 1992 짝수년생 = 2027 일반검진 대상 아님

// ---------- 공개 스냅샷 ----------
ok('공개 스냅샷: 2026-52 · 2026-12-20 · v7.2', pub.week === '2026-52' && pub.edition === '2026-12-20' && pub.methodology === 'v7.2');
ok('공개 스냅샷: 카테고리 건강검진센터', pub.category.key === 'services-health-checkup' && pub.category.questionsCount === 8 && pub.category.brandsCount === 278);
ok('공개 스냅샷: 순위 50곳', pub.category.ranking.length === 50 && pub.category.ranking[0].name === '한국의학연구소' && pub.category.ranking[0].score === 233.1);
ok('공개 스냅샷: NHIS 11위 40.3', pub.category.ranking[10].name === '국민건강보험공단' && pub.category.ranking[10].score === 40.3);
ok('공개 스냅샷: 상위 10곳에 NHIS 없음', pub.category.ranking.slice(0, 10).every((c) => c.name !== '국민건강보험공단'));
{
  const nhis = pub.category.mentionCounts.rows.find((r) => r.rank === 11);
  ok('공개 스냅샷: NHIS 언급 10/192', nhis.counts.reduce((a, b) => a + b, 0) === 10 && nhis.counts.length === 6);
}
ok('공개 스냅샷: 질문 8개, slug 중복 없음', pub.questions.length === 8 && new Set(pub.questions.map((q) => q.slug)).size === 8);
ok('공개 스냅샷: 모든 질문에 top 10·AI 답변 6곳', pub.questions.every((q) => q.top.length === 10 && q.aiAnswers.length === 6));
ok('공개 스냅샷: apiConnected=false, testMentions=null', pub.apiConnected === false && pub.testMentions === null);
ok('공개 스냅샷: 토요일 질문에 보건소 이름', pub.questions[0].aiAnswers.find((a) => a.model === 'claude').names.some((n) => n.includes('보건소')));
ok('공개 스냅샷: 직장인 질문 NHIS 3위', pub.questions[1].top[2].name === '국민건강보험공단');
// 현재 빌드에 쓴 스냅샷(공개 또는 API)
ok('사용 스냅샷: 주·에디션·방법론 표기', /^\d{4}-\d{2}/.test(snap.week) && Boolean(snap.edition) && /^v?\d/.test(snap.methodology));
ok('사용 스냅샷: 카테고리·순위 10곳 이상·질문 8개', snap.category.key === 'services-health-checkup' && snap.category.ranking.length >= 10 && snap.questions.length === 8 && new Set(snap.questions.map((q) => q.slug)).size === 8);
ok('사용 스냅샷: 모든 질문에 top·AI 답변 6곳', snap.questions.every((q) => Array.isArray(q.top) && q.top.length > 0 && q.aiAnswers.length === 6));
ok('사용 스냅샷: API 연결 시 원문 집계 존재', snap.source === 'public-pages' || (snap.apiConnected === true && snap.testMentions && Number.isInteger(snap.testMentions.totalAnswers)));

// ---------- 실제 GenRank API v2 연결·원문 검수 ----------
let auditData = null;
if (snap.apiConnected) {
  ok('API: source api-v2·경고 0', snap.source === 'api-v2' && Array.isArray(snap.api?.warnings) && snap.api.warnings.length === 0, JSON.stringify(snap.api?.warnings));
  ok('API: 2026-52 · 2026-12-20 · v7.2', snap.week === '2026-52' && snap.edition === '2026-12-20' && snap.methodology === 'v7.2');
  ok('API: 질문 8개·답변 48답·사전 v2', snap.questions.length === 8 && snap.testMentions.totalAnswers === 48 && snap.testMentions.questionCount === 8 && snap.testMentions.dictionaryVersion === 2);
  ok('API: 국가검진 언급 24/48(50%)', snap.testMentions.national.answers === 24 && snap.testMentions.national.share === 50);
  const tmRow = (id) => snap.testMentions.rows.find((r) => r.id === id);
  ok('API: 검사 집계 위내시경 19·대장내시경 16·뇌MRI 15·수면내시경 14·종합검진 31', tmRow('위내시경')?.answers === 19 && tmRow('대장내시경')?.answers === 16 && tmRow('뇌MRI')?.answers === 15 && tmRow('수면내시경')?.answers === 14 && tmRow('종합검진')?.answers === 31, JSON.stringify(snap.testMentions.rows.slice(0, 8).map((r) => [r.id, r.answers])));
  ok('API: 대장내시경은 second_or_paid(대장암 1차 아님)', tmRow('대장내시경')?.kind === 'second_or_paid');
  ok('API: 분변잠혈검사 0답', snap.testMentions.zeroTests.includes('분변잠혈검사') && !tmRow('분변잠혈'));
  ok('API: 4주 언급 표(matrix)·공단 10/192', snap.category.mentionCounts.source === 'api-v2:/categories/services-health-checkup/matrix' && snap.category.mentionCounts.rows.length === 15 && snap.category.mentionDenominatorPerModel === 32 && snap.highlights.nhisMentions.sum === 10 && snap.highlights.nhisMentions.outOf === 192);
  ok('API: 공단 11위·40.3점·17%', snap.highlights.nhisRank === 11 && snap.highlights.nhisScore === 40.3 && snap.highlights.nhisToTopPercent === 17);
  ok('API: 패널 가중치 합 100%', snap.panel.reduce((a, p) => a + p.weight, 0) === 100 && snap.panel.length === 6);
  ok('API: 질문 점수 정수·AI 답변 이름 6곳', snap.questions.every((q) => Number.isInteger(q.score) && q.aiAnswers.length === 6));
  const auditPathRel = path.join(ROOT, 'data/genrank-answer-audit.json');
  ok('검수: genrank-answer-audit.json 존재', fs.existsSync(auditPathRel));
  if (fs.existsSync(auditPathRel)) {
    auditData = JSON.parse(fs.readFileSync(auditPathRel, 'utf8'));
    const iss = (id) => auditData.issues.find((i) => i.id === id);
    ok('검수: 48답 전수·질문 8·모델 6', auditData.rows.length === 48 && auditData.totals.answers === 48 && auditData.totals.questions === 8 && auditData.totals.models === 6);
    ok('검수: 어긋남 4답(흉부 X선 2 · 2026 짝수년도 2)', iss('chest-xray-2027')?.count === 2 && iss('parity-2026')?.count === 2 && auditData.rows.filter((r) => r.verdict === 'issue').length === 4);
    ok('검수: 수면내시경 15답 중 비용 미표시 6답', iss('sleep-cost')?.count === 6 && iss('sleep-cost')?.of === 15);
    ok('검수: 대장내시경 16답 · 분변잠혈 0답', iss('colon-no-fit')?.count === 16 && auditData.rows.filter((r) => r.flags.includes('colonoscopy')).length === 16 && auditData.rows.filter((r) => r.flags.includes('fit')).length === 0);
    ok('검수: 공공 기관 이름 부른 답 8/48 · 공공 이름 9회', iss('public-bias')?.count === 8 && auditData.totals.publicEntityMentions === 9 && auditData.totals.entityMentions === 263);
    ok('검수: 국가검진 경로 없음 24답·지역 되묻기 4답', iss('no-national')?.count === 24 && iss('zero-entity')?.count === 4 && auditData.totals.zeroEntityAnswers === 4);
    ok('검수: 모든 행에 질문번호·모델·판정', auditData.rows.every((r) => r.q >= 1 && r.q <= 8 && r.modelLabel && ['issue', 'note', 'ok'].includes(r.verdict)));
    ok('검수: dist/data/answer-audit.json 배포본 존재', fs.existsSync(path.join(DIST, 'data/answer-audit.json')));
  }
}

// ---------- 1차 심사 개선판: AI 48답 경고를 도장 행에 결합 ----------
const aiCtx = createAiContext(snap, auditData);
{
  ok('AI 결합: 컨텍스트 활성(API 연결·48답 검수)', aiCtx.enabled === true && aiCtx.total === 48);
  const r99 = attachAi(computeCheckup(rules, { birthYear: 1999, sex: 'f', aid: 'h' }), aiCtx);
  ok('AI 결합 1999 여: AI 주의 3건(규칙 2 + 상태 1)', r99.ai.count === 3 && r99.ai.statusAlerts.length === 1, String(r99.ai.count));
  const cerv = r99.items.find((x) => x.item.slug === '국가-자궁경부암검진');
  ok('AI 결합 1999 여: 자궁경부암 행 경고 문구·질문 링크', Boolean(cerv?.ai?.short.includes('자궁경부암 검진')) && cerv.ai.links.some((l) => l.kind === 'question' && l.href.includes('/q/health-checkup-best-cancer-checkup')));
  ok('AI 결합 1999 여: 전화 문장에 AI 누락 확인 질문 추가', r99.askText.includes('자궁경부암 세포검사가 무료로 포함되는지'));
  const dep = r99.items.find((x) => x.item.slug === '국가-우울증검사');
  ok('AI 결합 1999 여: 사전 밖 행에도 GenRank 2026-52주 링크', dep?.ai?.links?.[0]?.kind === 'week' && dep.ai.links[0].href.includes('/w/2026-52/'));
  const r77 = attachAi(computeCheckup(rules, { birthYear: 1977, sex: 'm', aid: 'h' }), aiCtx);
  const chestRow = r77.items.find((x) => x.item.slug === '국가-흉부방사선검사');
  ok('AI 결합 1977 남: 흉부 X선 50세 기준 누락 2답 경고 + Q2 링크', Boolean(chestRow?.ai?.short.includes('2답이 50세 기준 누락')) && chestRow.ai.links[0].href.includes('/q/screening-centers-corporate-employee-checkups-ko'));
  const colonRow = r77.items.find((x) => x.item.slug === '국가-대장암검진');
  ok('AI 결합 1977 남: 대장내시경 16답 vs 무료 분변잠혈 0답 경고', Boolean(colonRow?.ai?.short.includes('16답')) && colonRow.ai.short.includes('0답') && colonRow.ai.links.length === 5);
  ok('AI 결합 1977 남: 전화 문장에 분변잠혈 확인 질문', r77.askText.includes('1차 무료 분변잠혈검사부터 받고'));
  const r87 = attachAi(computeCheckup(rules, { birthYear: 1987, sex: 'f', aid: 'h' }), aiCtx);
  const wiRow = r87.items.find((x) => x.item.slug === '국가-위암검진');
  ok('AI 결합 1987 여: 위암 행 수면내시경 15답 중 6답 비용 누락 경고', Boolean(wiRow?.ai?.short.includes('15답 중 6답')) && r87.askText.includes('수면(진정) 비용이 얼마인지'));
  const r98 = attachAi(computeCheckup(rules, { birthYear: 1998, sex: 'f', aid: 'h' }), aiCtx);
  ok('AI 결합 1998 여: 비대상 재방문 훅(2028·대장암 45세 개편)', r98.ai.revisit.heading.includes('2028') && r98.ai.revisit.lines.join(' ').includes('대장암') && r98.ai.revisit.lines.join(' ').includes('45세'));
  ok('AI 결합 대상자 재방문 훅: 2027-11-15 마감·월요일 07:00 KST', r99.ai.revisit.heading.includes('2027년 11월 15일') && r99.ai.revisit.lines.join(' ').includes('월요일 07:00'));
}

// ---------- 빌드 결과 ----------
if (!fs.existsSync(DIST)) {
  ok('dist 존재 (npm run build 먼저)', false);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(1);
}
const allFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else allFiles.push(p);
  }
})(DIST);
const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
ok('dist: HTML 300개 이상', htmlFiles.length >= 300, String(htmlFiles.length));
ok('dist: sitemap.xml·robots.txt·.nojekyll', ['sitemap.xml', 'robots.txt', '.nojekyll'].every((f) => fs.existsSync(path.join(DIST, f))));
const sitemap = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
ok('sitemap: URL 수 = HTML 수 - 404', locs.length === htmlFiles.length - 1, `${locs.length} vs ${htmlFiles.length - 1}`);
const basePrefix = 'https://wkahd1746-cmd.github.io/genrank-muryo-dojang/';
let missingLoc = 0;
for (const loc of locs) {
  const rel = loc.startsWith(basePrefix) ? loc.slice(basePrefix.length) : null;
  if (rel == null) { missingLoc += 1; continue; }
  const candidate = path.join(DIST, decodeURIComponent(rel), 'index.html');
  if (!fs.existsSync(candidate)) missingLoc += 1;
}
ok('sitemap: 모든 주소가 dist 파일과 대응', missingLoc === 0, String(missingLoc));

let badMeta = [];
let noindex = 0;
let noSource = 0;
let hasGrk = 0;
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8');
  const rel = path.relative(DIST, f);
  const title = html.match(/<title>([^<]+)<\/title>/);
  const desc = html.match(/<meta name="description" content="([^"]+)">/);
  const og = html.match(/<meta property="og:image" content="([^"]+)">/);
  const canon = html.match(/<link rel="canonical" href="([^"]+)">/);
  if (!title || !desc || !og || !canon) badMeta.push(rel);
  if (/noindex/i.test(html)) noindex += 1;
  if (rel !== '404.html' && !html.includes('출처: GenRank.com')) noSource += 1;
  if (/grk_[A-Za-z0-9]{16,}/.test(html)) hasGrk += 1;
}
ok('모든 HTML에 title·description·og:image·canonical', badMeta.length === 0, badMeta.slice(0, 3).join(','));
ok('noindex 없음', noindex === 0, String(noindex));
ok('모든 페이지에 "출처: GenRank.com" 표시', noSource === 0, String(noSource));
ok('HTML에 API 키 문자열 없음', hasGrk === 0);

const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
ok('홈: 첫 HTML에 기본 검진표(1999 여) 결과 포함', home.includes('1999년생 여성 · 만 28세 · 건강보험') && home.includes('무료 도장 4개') && home.includes('자궁경부암 검진'));
ok('홈: 측정 주·에디션·방법론 표기', home.includes(snap.week) && home.includes(snap.edition) && home.includes(snap.methodology));
ok('홈: GenRank 질문 원문 링크 8개', (home.match(/https:\/\/www\.genrank\.com\/ko-kr\/q\//g) || []).length >= 8);
ok('홈: 원문 분석 표 상태(API 전 안내 또는 API 집계)', snap.apiConnected ? home.includes('원문 답변 자동 집계') : (home.includes('API 연결 전') && home.includes('지어내지 않습니다')));
if (snap.apiConnected) {
  ok('홈: API 연결 후 "API 연결 전" 없음', !home.includes('API 연결 전'));
  ok('홈: 원문 답변 검수 48답 전수 절', home.includes('원문 답변 검수 — 48답 전수 대조') && home.includes('검수 표 펼치기 — 48답 전수'));
  ok('홈: 검수표 48행(vchip 48개)', (home.match(/class="vchip/g) || []).length === 48);
  ok('홈: 검증된 어긋남 사례(흉부 X선·짝수년도·수면내시경 비용·분변잠혈)', ['흉부 X선을 나이 제한 없이 기본 국가검진 항목으로 말함', '2026년(짝수년도) 기준으로 출생연도 대상을 안내', '수면(진정) 비용이 별도·비급여', '분변잠혈검사는 한 번도 나오지 않음'].every((s) => home.includes(s)));
  ok('홈: 검사 대조표에 위내시경·대장내시경·수면내시경·뇌 MRI', ['>위내시경<', '>대장내시경<', '>수면내시경<', '>뇌 MRI<'].every((s) => home.includes(s)));
  ok('홈: 0답 사전 항목 안내(분변잠혈검사·자궁경부암 검진)', home.includes('원문에서 한 번도 나오지 않은 사전 항목') && home.includes('자궁경부암 검진'));
  ok('질문 페이지: API 엔티티 이름 안내', fs.readFileSync(path.join(DIST, 'ai/health-checkup-best-endoscopy/index.html'), 'utf8').includes('/questions/results'));
  ok('소개 페이지: API v2 경로 안내', ['/categories/services-health-checkup/rankings', '/categories/services-health-checkup/matrix', '/questions/results', 'genrank-answer-audit.json'].every((s) => fs.readFileSync(path.join(DIST, 'about/index.html'), 'utf8').includes(s)));
  ok('한계 페이지: 사전 정규식·검수표 안내', fs.readFileSync(path.join(DIST, 'limits/index.html'), 'utf8').includes('사전 정규식 추출') && fs.readFileSync(path.join(DIST, 'limits/index.html'), 'utf8').includes('genrank-answer-audit.json'));
  ok('소개·한계 페이지: "API 키가 없어서" 없음', !['about/index.html', 'limits/index.html'].some((p) => fs.readFileSync(path.join(DIST, p), 'utf8').includes('API 키가 없어서')));
}
ok('홈: 흉부 X선 50세 이상 안내', home.includes('흉부 X선 검사는 2027년부터 50세 이상만'));
ok('홈: 로딩·오류 문구(느림·실패) 스크립트에 존재', fs.readFileSync(path.join(DIST, 'assets/app.js'), 'utf8').includes('3초 넘게') && fs.readFileSync(path.join(DIST, 'assets/app.js'), 'utf8').includes('불러오지 못했어요'));
ok('홈: rel 링크 오류 없음(주요 대상 파일 존재)', ['test/국가-자궁경부암검진/index.html', 'ai/health-checkup-best-general/index.html', 'center/국민건강보험공단/index.html', 'sheet/1999-f-h/index.html', `week/${snap.week}/index.html`, 'about/index.html', 'limits/index.html'].every((p) => fs.existsSync(path.join(DIST, p))));

// ---------- 1차 심사 개선판: 개별 데이터 옆 GenRank.com 링크 ----------
{
  const grM = JSON.parse(fs.readFileSync(path.join(DIST, 'genrank-links.json'), 'utf8'));
  const allowed = new Set([
    snap.category.url,
    snap.category.weekUrl,
    ...snap.questions.map((q) => q.url),
    ...snap.category.ranking.map((c) => c.entityUrl),
  ]);
  ok('GenRank 링크 목록: 52개 이상·질문 8·측정 주 1·카테고리 1·기관 30 이상', grM.total >= 50 && grM.byKind.question === 8 && grM.byKind.week === 1 && grM.byKind.category === 1 && grM.byKind.entity >= 30, JSON.stringify(grM.byKind));
  ok('GenRank 링크: 모두 API v2·공개 스냅샷에 있는 주소', grM.links.every((l) => allowed.has(l.url)));
  const linkCheck = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/genrank-link-check.json'), 'utf8'));
  const okSet = new Set(linkCheck.links.filter((l) => l.ok).map((l) => l.url));
  ok('GenRank 링크 HTTP 검증 기록: 실패 0 · 전부 ok', linkCheck.failed === 0 && linkCheck.ok === linkCheck.total && linkCheck.total >= grM.total, `${linkCheck.ok}/${linkCheck.total}`);
  ok('GenRank 링크 HTTP 검증: 질문 8·카테고리·측정 주·상위 30 기관 모두 ok', [...snap.questions.map((q) => q.url), snap.category.url, snap.category.weekUrl, ...snap.category.ranking.slice(0, 30).map((c) => c.entityUrl)].every((u) => okSet.has(u)));
  const stampRows = home.match(/<li class="stamp-row"[\s\S]*?<\/li>/g) || [];
  ok('홈: 검진표 행마다 GenRank.com 링크', stampRows.length === 4 && stampRows.every((r) => /data-genrank-link="(question|week)"/.test(r) && r.includes('https://www.genrank.com/ko-kr/')), String(stampRows.length));
  ok('홈: 첫 행 AI 경고(국가검진 경로 누락) + GenRank 질문 링크', /row-ai[\s\S]*?국가검진·공단 경로를 말하지 않음[\s\S]*?data-genrank-link="question"/.test(stampRows[0] || ''));
  ok('홈: 자궁경부암 행 0답 경고 + GenRank 질문 링크', (stampRows[3] || '').includes('자궁경부암 검진') && (stampRows[3] || '').includes('data-genrank-link="question"'));
  const tmRows = home.match(/<tr data-test="[^"]+">[\s\S]*?<\/tr>/g) || [];
  ok('홈: AI 대조표 14행마다 GenRank.com 질문 링크', tmRows.length === 14 && tmRows.every((r) => r.includes('data-genrank-link="question"') && r.includes('https://www.genrank.com/ko-kr/q/')), String(tmRows.length));
  const auditRows = home.match(/<li class="audit-row[\s\S]*?<\/li>/g) || [];
  ok('홈: 원문 검수표 48행마다 GenRank.com 질문 링크', auditRows.length === 48 && auditRows.every((r) => r.includes('data-genrank-link="question"') && r.includes('https://www.genrank.com/ko-kr/q/')), String(auditRows.length));
  const rankBlock = home.match(/<tbody>([\s\S]*?)<\/tbody>/);
  const rankTrs = rankBlock ? rankBlock[1].match(/<tr[\s\S]*?<\/tr>/g) || [] : [];
  ok('홈: 기관 순위 11행마다 GenRank.com 기관 페이지 링크', rankTrs.length === 11 && rankTrs.every((r) => r.includes('data-genrank-link="entity"') && r.includes('https://www.genrank.com/ko-kr/e/')), String(rankTrs.length));
  const qRows = home.match(/<li class="q-row"[\s\S]*?<\/li>/g) || [];
  ok('홈: 질문 카드 8개마다 GenRank.com 질문 링크', qRows.length === 8 && qRows.every((r) => r.includes('data-genrank-link="question"') && r.includes('https://www.genrank.com/ko-kr/q/')));
  const colonTest = fs.readFileSync(path.join(DIST, 'test/국가-대장암검진/index.html'), 'utf8');
  ok('검사 페이지: AI 48답 경고 + GenRank 질문 링크', colonTest.includes('AI가 대장내시경을 16답 말할 때 무료 1차 분변잠혈검사는 0답') && colonTest.includes('data-genrank-link="question"'));
  const sheet87 = fs.readFileSync(path.join(DIST, 'sheet/1987-f-h/index.html'), 'utf8');
  ok('검진표 페이지(1987 여): 위암 행 수면내시경 경고·GenRank 링크', sheet87.includes('수면내시경 15답 중 6답') && sheet87.includes('data-genrank-link="question"'));
  const qPage = fs.readFileSync(path.join(DIST, 'ai/health-checkup-best-general/index.html'), 'utf8');
  const qTop = qPage.match(/<tbody>([\s\S]*?)<\/tbody>/);
  const qTrs = qTop ? qTop[1].match(/<tr[\s\S]*?<\/tr>/g) || [] : [];
  ok('질문 페이지: 상위 10곳 행마다 GenRank.com 링크', qTrs.length === 10 && qTrs.every((r) => /data-genrank-link="(entity|question)"/.test(r)), String(qTrs.length));
  const weekHtml2 = fs.readFileSync(path.join(DIST, `week/${snap.week}/index.html`), 'utf8');
  ok('주차 페이지: 상위 20곳 행마다 GenRank.com 기관 링크', (weekHtml2.match(/data-genrank-link="entity"/g) || []).length >= 20);
  const centerHtml = fs.readFileSync(path.join(DIST, 'center/국민건강보험공단/index.html'), 'utf8');
  ok('기관 페이지: GenRank.com 기관 페이지 링크', centerHtml.includes('data-genrank-link="entity"') && centerHtml.includes(snap.category.ranking.find((c) => c.name === '국민건강보험공단').entityUrl));
  ok('GenRank 링크 href에 인코딩 안 된 한글 없음', !/href="https:\/\/www\.genrank\.com\/[^"]*[가-힣]/.test(home + qPage + centerHtml + weekHtml2 + colonTest));
}

// ---------- 1차 심사 개선판: 페이지별 메타 고유성 ----------
{
  const metaMaps = { title: new Map(), desc: new Map(), ogTitle: new Map(), ogImage: new Map(), canonical: new Map() };
  const metaIssues = [];
  const subpageKinds = { sheet: 0, test: 0, ai: 0, center: 0, week: 0 };
  for (const f of htmlFiles) {
    const rel = path.relative(DIST, f).split(path.sep).join('/');
    if (rel === '404.html') continue;
    const html = fs.readFileSync(f, 'utf8');
    const get = (re) => (html.match(re) || [])[1] || '';
    const t = get(/<title>([^<]+)<\/title>/);
    const d = get(/<meta name="description" content="([^"]+)">/);
    const ot = get(/<meta property="og:title" content="([^"]+)">/);
    const oi = get(/<meta property="og:image" content="([^"]+)">/);
    const c = get(/<link rel="canonical" href="([^"]+)">/);
    if (!t || !d || !ot || !oi || !c) metaIssues.push(`${rel}:missing`);
    for (const [k, v] of [['title', t], ['desc', d], ['ogTitle', ot], ['ogImage', oi], ['canonical', c]]) {
      if (!v) continue;
      if (metaMaps[k].has(v)) metaIssues.push(`${rel}:dup-${k}`);
      else metaMaps[k].set(v, rel);
    }
    if (oi) {
      const oiRel = oi.replace(basePrefix, '');
      if (!fs.existsSync(path.join(DIST, decodeURIComponent(oiRel)))) metaIssues.push(`${rel}:no-og-file`);
    }
    for (const k of Object.keys(subpageKinds)) if (rel.startsWith(k + '/')) subpageKinds[k] += 1;
  }
  ok('모든 하위 페이지: title·description·og:title·og:image·canonical 고유 + og 파일 존재', metaIssues.length === 0, metaIssues.slice(0, 3).join(','));
  ok('하위 페이지 수: 검진표 252·검사 26·질문 8·기관 30·주차 1', subpageKinds.sheet === 252 && subpageKinds.test === 26 && subpageKinds.ai === 8 && subpageKinds.center === 30 && subpageKinds.week === 1, JSON.stringify(subpageKinds));
}

// ---------- 1차 심사 개선판: 안정성(상태 UI·API 문서) ----------
{
  const appSrc = fs.readFileSync(path.join(DIST, 'assets/app.js'), 'utf8');
  ok('상태 UI: 3초 지연·실패·빈 결과 문구가 클라이언트 코드에 존재', ['3초 넘게', '불러오지 못했어요', '아직 받은 AI 자료가 비어 있어요', 'res.json()'].every((s) => appSrc.includes(s)));
  ok('상태 UI: 빈 결과·오류 DOM이 role=status/alert로 존재', /id="ai-empty"[^>]*role="status"/.test(home) && /id="ai-error"[^>]*role="alert"/.test(home) && home.includes('id="retry-ai"'));
  ok('상태 UI: 지연 안내는 role=status(aria-live) 영역', /id="reload-status"[^>]*role="status"/.test(home) && home.includes('aria-live="polite"'));
  ok('상태 UI: 빈 결과·오류 기본 숨김(hidden)', /id="ai-error"[^>]*hidden/.test(home) && /id="ai-empty"[^>]*hidden/.test(home));
  ok('HTML: noscript에 데이터 오류 폴백 안내', /<noscript>[\s\S]*?불러오지 못해도[\s\S]*?<\/noscript>/.test(home));
  ok('홈: 매주 월요일 07:00 KST 자동 갱신·cron 표기', home.includes('매주 월요일 07:00 KST') && home.includes('0 22 * * 0'));
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const readmePaths = ['/categories/{key}/questions', '/questions/results', '/models', '/methodology', '/categories/{key}/rankings', '/categories/{key}/matrix', '/history', 'GET /api/v2/runs'];
  ok('README: fetch_genrank.mjs 호출 API 경로 8개 + /history 대조를 GET·전체 경로로 표기', readmePaths.every((p) => readme.includes(p)) && readme.includes('/api/v2/categories/{key}?language=ko') && readme.includes('| GET |'));
  ok('README: 현재 상태(공개 저장소·Pages 배포·YouTube·참가번호 0622) 갱신', readme.includes('wHTH2LdVxVk') && readme.includes('0622') && readme.includes('GitHub Pages 배포') && !readme.includes('공모전 제출은 **하지 않았습니다**'));
  ok('README: sitemap 주소 수 = 실제와 일치', readme.includes(`${locs.length}개 주소`), String(locs.length));
  const aboutHtml = fs.readFileSync(path.join(DIST, 'about/index.html'), 'utf8');
  ok('소개 페이지: cron·API 경로 표기', aboutHtml.includes('0 22 * * 0') && ['/api/v2/runs', '/questions/results', '/rankings', '/matrix', '/models', '/methodology'].every((p) => aboutHtml.includes(p)));
}

ok('robots.txt: 전체 허용 + sitemap', fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8').includes('Allow: /') && fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8').includes('Sitemap:'));
for (const [name, file] of [['홈', 'index.html'], ['검사', 'test/국가-위암검진/index.html'], ['질문', 'ai/health-checkup-best-endoscopy/index.html'], ['센터', 'center/국민건강보험공단/index.html'], ['검진표', 'sheet/1999-f-h/index.html']]) {
  const html = fs.readFileSync(path.join(DIST, file), 'utf8');
  ok(`${name} 페이지: 출처 표기`, html.includes('출처: GenRank.com'));
  ok(`${name} 페이지: og:image 파일 존재`, (() => { const og = html.match(/<meta property="og:image" content="([^"]+)">/)[1]; const rel = og.replace(basePrefix, ''); return fs.existsSync(path.join(DIST, decodeURIComponent(rel))); })());
}
// 1998 여 검진표 페이지: 다음 차례 2028
ok('1998 여 검진표 페이지: 다음 차례 2028', fs.readFileSync(path.join(DIST, 'sheet/1998-f-h/index.html'), 'utf8').includes('다음 차례는 2028년'));

// ---------- 저장소 전체 키 노출 검사 ----------
let leaked = [];
(function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.github'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) scan(p);
    else if (/\.(mjs|js|json|md|yml|yaml|html|txt|py)$/.test(e.name)) {
      const t = fs.readFileSync(p, 'utf8');
      if (/grk_[A-Za-z0-9]{20,}/.test(t)) leaked.push(path.relative(ROOT, p));
      if (/GENRANK_API_KEY\s*[:=]\s*["'][A-Za-z0-9_\-]{12,}/.test(t)) leaked.push(path.relative(ROOT, p));
    }
  }
})(ROOT);
ok('저장소에 실제 API 키 없음', leaked.length === 0, leaked.join(','));

console.log(`\n${pass} passed, ${fail} failed · html ${htmlFiles.length} · snapshot ${snap.source}`);
process.exit(fail ? 1 : 0);
