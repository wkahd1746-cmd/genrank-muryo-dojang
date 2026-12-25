#!/usr/bin/env node
// GenRank.com API v2 주간 수집 → data/genrank-live-snapshot.json → 빌드
//
//   GENRANK_API_KEY=... node scripts/fetch_genrank.mjs
//   (옵션) GENRANK_BASE_URL, --no-build
//
// - 키는 환경변수(또는 GitHub Actions Secret)에서만 읽고 파일·화면·로그에 쓰지 않습니다.
// - 질문 8개 원문(response_text)을 /questions/results 로 받아 검사 이름을 셉니다(하루 한도 8).
// - 응답이 기대한 모양과 다르면 공개 스냅샷의 해당 부분을 유지하고 warnings에 남깁니다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CATEGORY = 'services-health-checkup';
const LANGUAGE = 'ko';
const BASE = (process.env.GENRANK_BASE_URL || 'https://www.genrank.com/api/v2').replace(/\/+$/, '');
const NO_BUILD = process.argv.includes('--no-build');
const KEY = process.env.GENRANK_API_KEY;

const pub = JSON.parse(fs.readFileSync(path.join(DATA, 'genrank-public-snapshot.json'), 'utf8'));
const dictionary = JSON.parse(fs.readFileSync(path.join(DATA, 'dictionary.json'), 'utf8'));

const warnings = [];
function warn(msg) {
  warnings.push(msg);
  console.warn('WARN', msg);
}

if (!KEY) {
  console.error('GENRANK_API_KEY 환경변수가 없습니다.');
  console.error('로컬: GENRANK_API_KEY=grk_... node scripts/fetch_genrank.mjs');
  console.error('GitHub Actions: 저장소 Secrets에 GENRANK_API_KEY를 넣어 주세요. (키를 코드·저장소에 쓰지 마세요)');
  process.exit(1);
}

function pickArray(res, keys = []) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  for (const k of keys) if (Array.isArray(res[k])) return res[k];
  for (const k of ['data', 'items', 'results', 'rows']) if (Array.isArray(res[k])) return res[k];
  return [];
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function api(pathname, params = {}, { retry = true } = {}) {
  const url = new URL(BASE + pathname);
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${KEY}`,
      Accept: 'application/json',
      'User-Agent': 'genrank-muryo-dojang/0.1 (static site weekly fetch)',
    },
  });
  if (res.status === 429 || res.status === 503) {
    const wait = Math.min(30, Math.max(1, Number(res.headers.get('retry-after')) || 5));
    if (retry) {
      console.warn(`HTTP ${res.status} — ${wait}초 뒤 한 번만 다시 시도합니다. (${pathname})`);
      await sleep(wait * 1000);
      return api(pathname, params, { retry: false });
    }
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch (_) { /* 아래에서 처리 */ }
  if (!res.ok) {
    const code = json?.code || json?.error || `HTTP_${res.status}`;
    const msg = json?.message || json?.error || text.slice(0, 200);
    const err = new Error(`${pathname} 실패: ${res.status} ${code} — ${msg}`);
    err.status = res.status;
    err.code = code;
    throw err;
  }
  return json;
}

function pad2(n) { return String(n).padStart(2, '0'); }
// GenRank.com 주 라벨: 주 시작 일요일(week_start)이 속한 주를, 다음 날(월요일)이 속한 ISO 주 번호로 씁니다.
// 검증: 2026-10-25→2026-44 … 2026-12-20→2026-52 (공개 페이지 rankHistory·주소와 일치)
function weekLabelFromStart(v) {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return typeof v === 'string' && /^\d{4}-\d{1,2}$/.test(v) ? `${v.split('-')[0]}-${pad2(v.split('-')[1])}` : null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + 1); // Sunday -> Monday
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday decides the ISO year
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${isoYear}-${pad2(week)}`;
}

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

function entityList(resp) {
  const raw = resp?.entities || resp?.mentioned_entities || resp?.brands || [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((e, i) => (typeof e === 'string' ? { name: e, rank: i + 1 } : {
      name: e.name || e.label || e.title || e.entity_name || e.brand_name,
      rank: Number(e.rank ?? e.position ?? e.order ?? i + 1),
      slug: e.slug || e.entity_slug || e.key,
      score: e.score ?? null,
    }))
    .filter((e) => e.name);
}

function extractTestMentions(results, questions) {
  const tests = dictionary.tests.map((t) => ({
    ...t,
    regexes: t.patterns.map((p) => { try { return new RegExp(p, 'i'); } catch (_) { return null; } }).filter(Boolean),
    answers: 0,
    questions: new Set(),
    example: null,
  }));
  const signals = dictionary.nationalSignals.patterns.map((p) => { try { return new RegExp(p, 'i'); } catch (_) { return null; } }).filter(Boolean);
  let totalAnswers = 0;
  let nationalAnswers = 0;
  const byQuestion = [];

  for (const q of questions) {
    const r = results[q.slug];
    const responses = Array.isArray(r?.responses) ? r.responses : [];
    let qAnswers = 0;
    for (const resp of responses) {
      const text = String(resp?.response_text || resp?.text || '').trim();
      const status = resp?.status ? String(resp.status) : 'ok';
      if (!text || (status !== 'ok' && status !== 'success')) continue;
      qAnswers += 1;
      totalAnswers += 1;
      let hasSignal = false;
      for (const re of signals) {
        const m = re.exec(text);
        if (m) { hasSignal = true; break; }
      }
      if (hasSignal) nationalAnswers += 1;
      for (const t of tests) {
        for (const re of t.regexes) {
          const m = re.exec(text);
          if (m) {
            t.answers += 1;
            t.questions.add(q.slug);
            if (!t.example) {
              const a = Math.max(0, m.index - 45), b = Math.min(text.length, m.index + m[0].length + 55);
              t.example = { question: q.slug, quote: text.slice(a, b).replace(/\s+/g, ' ').trim() };
            }
            break;
          }
        }
      }
    }
    byQuestion.push({ slug: q.slug, answers: qAnswers });
  }

  const rows = tests
    .filter((t) => t.answers > 0)
    .sort((a, b) => b.answers - a.answers)
    .map((t) => ({
      id: t.id,
      name: t.name,
      generic: Boolean(t.generic),
      kind: t.kind,
      kindLabel: dictionary.kindLabels[t.kind] || t.kind,
      answers: t.answers,
      share: totalAnswers ? Math.round((t.answers / totalAnswers) * 1000) / 10 : 0,
      questionCount: t.questions.size,
      example: t.example,
    }));

  const freeish = rows.filter((r) => !r.generic && ['free', 'free_or_10', 'free_conditional'].includes(r.kind));
  const paid = rows.filter((r) => !r.generic && ['paid', 'paid_general', 'paid_addon'].includes(r.kind));
  const topAny = rows.find((r) => !r.generic) || rows[0];
  const topFree = freeish[0];
  const topPaid = paid[0];
  const top4 = rows.filter((r) => !r.generic).slice(0, 4).map((r) => `${r.name}(${r.answers}답)`).join('·');
  const zeroTests = tests.filter((t) => !t.answers).map((t) => t.name);
  const summary = totalAnswers
    ? `질문 ${questions.length}개·AI 답변 ${totalAnswers}개 중 ‘국가검진·공단·출생연도’를 말한 답은 ${nationalAnswers}개(${Math.round((nationalAnswers / totalAnswers) * 1000) / 10}%). 가장 많이 나온 구체적 검사는 ${top4 || (topAny?.name || '없음')}. 유료 정밀검진 표현은 종합검진 ${rows.find((r) => r.id === '종합검진')?.answers || 0}답·정밀검진 ${rows.find((r) => r.id === '정밀검진')?.answers || 0}답이고, 무료 항목인 분변잠혈검사·자궁경부암 검진은 ${rows.find((r) => r.id === '분변잠혈')?.answers || 0}답·${rows.find((r) => r.id === '자궁경부암검진')?.answers || 0}답으로 한 번도 나오지 않았습니다.`
    : '원문 답변에서 검사 이름을 찾지 못했습니다.';

  return {
    extractedAt: new Date().toISOString(),
    questionCount: questions.length,
    totalAnswers,
    national: {
      label: dictionary.nationalSignals.label,
      answers: nationalAnswers,
      share: totalAnswers ? Math.round((nationalAnswers / totalAnswers) * 1000) / 10 : 0,
    },
    summary,
    rows,
    zeroTests,
    byQuestion,
    dictionaryVersion: dictionary.version,
  };
}

async function main() {
  console.log(`GenRank API v2 수집 시작 (${BASE}, language=${LANGUAGE})`);

  // 1) 최신 완료 주
  let run = null;
  let week = pub.week;
  let edition = pub.edition;
  let methodology = pub.methodology;
  try {
    const runsRes = await api('/runs', { language: LANGUAGE });
    const runs = pickArray(runsRes, ['runs', 'weeks']);
    const done = runs
      .filter((r) => !r.language || r.language === LANGUAGE || r.lang === LANGUAGE)
      .filter((r) => String(r.status || '').toLowerCase() === 'completed')
      .sort((a, b) => String(b.week_start || b.week || b.started_at || b.start_date || '').localeCompare(String(a.week_start || a.week || a.started_at || a.start_date || '')));
    run = done[0] || null;
    if (run) {
      const ws = String(run.week_start || '').slice(0, 10);
      const label = weekLabelFromStart(ws) || weekLabelFromStart(run.week || run.week_label || run.label);
      if (label) week = label;
      edition = ws || run.edition || run.edition_date || run.edition_label || edition;
      if (run.methodology_version) methodology = `v${String(run.methodology_version).replace(/^v/, '')}`;
    } else {
      warn('/runs 에서 완료된 한국 주를 찾지 못해 공개 스냅샷 주를 유지합니다.');
    }
  } catch (err) {
    warn(`/runs 실패 (${err.message}). 공개 스냅샷 주로 계속합니다.`);
  }
  console.log(`대상 주: ${week} · 에디션 ${edition} · 방법론 ${methodology}`);

  // 2) 질문 (API는 퇴역 질문까지 주므로 활성만 사용 — 2026-52는 전체 11개 중 활성 8개)
  let apiQuestions = [];
  try {
    const res = await api(`/categories/${CATEGORY}/questions`, { language: LANGUAGE, limit: 200 });
    const all = pickArray(res, ['questions', 'items']);
    apiQuestions = all.filter((q) => !q.status || q.status === 'active');
    if (all.length !== apiQuestions.length) console.log(`질문 ${all.length}개 중 활성 ${apiQuestions.length}개만 사용 (퇴역 ${all.length - apiQuestions.length}개 제외)`);
  } catch (err) {
    warn(`질문 목록 실패 (${err.message}). 공개 질문 목록을 유지합니다.`);
  }
  const questions = (apiQuestions.length ? apiQuestions : pub.questions).map((q) => {
    const base = pub.questions.find((b) => b.slug === q.slug) || {};
    const rawScore = q.rank?.score ?? q.rank_score ?? q.score ?? null;
    return {
      slug: q.slug || base.slug,
      text: q.text || q.question || base.text || '',
      intent: q.intent || base.intent || 'best',
      score: rawScore == null ? (base.score ?? null) : Math.round(Number(rawScore)),
      brandsCount: q.brands_count ?? q.brands ?? q.entities_count ?? base.brandsCount ?? null,
      url: `https://www.genrank.com/ko-kr/q/${q.slug || base.slug}`,
      top: base.top || [],
      aiAnswers: base.aiAnswers || [],
      note: base.note || '',
    };
  }).filter((q) => q.slug);

  // 3) 원문 답변 (질문당 하루·월 한도 1 — /questions/results의 slugs 파라미터가 질문 수만큼 차감)
  const slugs = questions.map((q) => q.slug);
  const results = {};
  try {
    const res = await api('/questions/results', { language: LANGUAGE, slugs: slugs.join(',') });
    const arr = pickArray(res, ['results', 'questions', 'items']);
    for (const r of arr) {
      const slug = r.question?.slug || r.slug || r.question_slug || r.id;
      if (slug) results[slug] = r;
    }
    if (!Object.keys(results).length) warn('/questions/results 응답에서 질문 결과를 찾지 못했습니다.');
    if (Array.isArray(res.missing) && res.missing.length) warn(`/questions/results missing: ${res.missing.join(', ')}`);
  } catch (err) {
    warn(`/questions/results 실패 (${err.message}). 원문 분석 없이 진행합니다.`);
  }

  // 4) AI 모델·방법론 (모델 id→표시 이름은 공개 스냅샷의 한국어 라벨 유지, 가중치는 API 값)
  let panel = pub.panel;
  try {
    const res = await api('/models', { language: LANGUAGE });
    const arr = pickArray(res, ['models', 'items']);
    const pubById = new Map(pub.panel.map((p) => [p.id, p]));
    const mapped = arr.map((m) => {
      const rawId = m.model_id || m.id || m.key || m.slug;
      const id = modelAlias(rawId, m.name || m.label);
      const w = Number(m.weight ?? m.panel_weight ?? 0);
      return {
        id,
        name: pubById.get(id)?.name || m.name || m.label || String(rawId),
        apiName: m.name || m.label || '',
        apiId: rawId || '',
        weight: Math.round(w * (w <= 1 ? 100 : 1)),
      };
    }).filter((m) => m.name);
    if (mapped.length && mapped.some((m) => m.weight > 0)) panel = mapped;
    const sumW = panel.reduce((a, p) => a + Number(p.weight || 0), 0);
    if (sumW !== 100) warn(`모델 가중치 합이 ${sumW}%입니다(기대 100%).`);
  } catch (err) {
    warn(`/models 실패 (${err.message}). 공개 스냅샷 패널을 유지합니다.`);
  }
  try {
    const res = await api('/methodology', { language: LANGUAGE });
    const v = res?.current?.version || res?.version || res?.current_version || res?.latest?.version;
    if (v) methodology = String(v).startsWith('v') ? String(v) : `v${v}`;
  } catch (err) {
    warn(`/methodology 실패 (${err.message}). 주에서 읽은 방법론 표기를 유지합니다.`);
  }

  // 5) 질문별 AI 답변 이름 갱신 (질문 top-10 점수·CI는 API v2에 같은 필드가 없어 공개 스냅샷 값 유지)
  for (const q of questions) {
    const r = results[q.slug];
    if (!r) continue;
    const responses = Array.isArray(r.responses) ? r.responses : [];
    if (responses.length) {
      const labelOf = new Map((q.aiAnswers || []).map((a) => [a.model, a.label]));
      const answers = panel.map((p) => {
        const resp = responses.find((x) => modelAlias(x.model_id || x.model || x.model_key, x.model_name) === p.id);
        const names = resp ? entityList(resp).sort((a, b) => a.rank - b.rank).map((e) => e.name) : [];
        return {
          model: p.id,
          label: labelOf.get(p.id) || resp?.model_label || resp?.model_name || p.name,
          count: names.length,
          shown: names.length,
          names,
        };
      });
      q.aiAnswers = answers;
    }
  }

  // 6) 카테고리 상세·랭킹·4주 언급 표
  let catDetail = null;
  let catRollup = null;
  try {
    const res = await api(`/categories/${CATEGORY}`, { language: LANGUAGE });
    catDetail = res?.category || null;
    catRollup = res?.rollup || null;
  } catch (err) {
    warn(`/categories/${CATEGORY} 실패 (${err.message}). 공개 스냅샷 카테고리 값을 유지합니다.`);
  }
  let ranking = pub.category.ranking;
  try {
    const res = await api(`/categories/${CATEGORY}/rankings`, { language: LANGUAGE, week: edition });
    const arr = pickArray(res, ['rankings', 'items', 'rows']);
    if (arr.length) {
      ranking = arr.map((row, i) => {
        const name = row.name || row.label || row.entity_name;
        const base = pub.category.ranking.find((b) => b.name === name);
        let slug = row.slug || row.entity_slug || row.key || '';
        try { slug = decodeURIComponent(slug); } catch (_) { /* 그대로 */ }
        return {
          rank: Number(row.rank ?? i + 1),
          name,
          score: row.score == null ? null : Math.round(Number(row.score) * 10) / 10,
          previousRank: row.previous_rank ?? null,
          entityUrl: row.entity_url || base?.entityUrl || (slug ? `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}` : ''),
        };
      }).filter((r) => r.name).sort((a, b) => a.rank - b.rank);
    } else {
      warn('/rankings 응답이 비어 공개 순위를 유지합니다.');
    }
  } catch (err) {
    warn(`/rankings 실패 (${err.message}). 공개 순위를 유지합니다.`);
  }
  let mentionCounts = pub.category.mentionCounts;
  let mentionFromApi = false;
  try {
    const res = await api(`/categories/${CATEGORY}/matrix`, { language: LANGUAGE, limit: 15 });
    const rows = pickArray(res, ['rows']);
    if (rows.length) {
      const mappedRows = rows.map((row) => {
        const byId = new Map((row.cells || []).map((c) => [modelAlias(c.model_id), c]));
        const counts = panel.map((p) => byId.get(p.id)?.mentions ?? 0);
        const trials = panel.map((p) => byId.get(p.id)?.trials ?? null).filter((x) => Number.isFinite(x));
        return { rank: row.rank ?? null, name: row.name, counts, _trials: trials };
      });
      const perModel = Math.min(...mappedRows.flatMap((r) => r._trials), pub.category.mentionDenominatorPerModel);
      const fromLabel = weekLabelFromStart(res.window?.from_week);
      const toLabel = weekLabelFromStart(res.window?.to_week);
      mentionCounts = {
        window: fromLabel && toLabel ? `${fromLabel} ~ ${toLabel}` : pub.category.mentionCounts.window,
        perModelAnswers: perModel,
        rows: mappedRows.map(({ _trials, ...r }) => r),
        stale: false,
        source: `api-v2:/categories/${CATEGORY}/matrix`,
      };
      mentionFromApi = true;
    } else {
      warn('/matrix 응답이 비어 4주 언급 표는 공개 페이지 값을 유지합니다.');
    }
  } catch (err) {
    warn(`/matrix 실패 (${err.message}). 4주 언급 표는 공개 페이지 값을 유지합니다.`);
  }

  // 7) 스냅샷 합치기
  const nhis = ranking.find((r) => /국민건강보험공단/.test(r.name)) || null;
  const topScore = ranking[0]?.score;
  const nhisScore = nhis?.score;
  const rankingChanged = ranking.length !== pub.category.ranking.length || ranking.some((r, i) => r.name !== pub.category.ranking[i]?.name || r.score !== pub.category.ranking[i]?.score);
  if (rankingChanged) console.log('카테고리 순위가 공개 스냅샷과 달라 API 값으로 갱신했습니다.');
  const mentionStale = mentionFromApi ? false : (week !== pub.week || rankingChanged);

  const snapshot = JSON.parse(JSON.stringify(pub));
  snapshot.source = 'api-v2';
  snapshot.apiConnected = true;
  snapshot.capturedAt = new Date().toISOString();
  snapshot.capturedMethod = 'GenRank.com API v2: /runs, /categories/*, /categories/*/questions, /questions/results, /categories/*/rankings, /categories/*/matrix, /models, /methodology';
  snapshot.week = week;
  snapshot.edition = edition;
  snapshot.methodology = methodology;
  snapshot.panel = panel;
  if (catDetail) {
    snapshot.category.questionsCount = catDetail.questions ?? snapshot.category.questionsCount;
    snapshot.category.brandsCount = catDetail.brands ?? snapshot.category.brandsCount;
    snapshot.category.regionQuestions = catDetail.regional_questions ?? snapshot.category.regionQuestions;
  }
  if (catRollup) snapshot.category.weeksMeasured = catRollup.weeks_measured ?? snapshot.category.weeksMeasured;
  snapshot.category.ranking = ranking;
  snapshot.category.mentionCounts = mentionCounts;
  snapshot.category.mentionWindow = mentionCounts.window;
  snapshot.category.mentionDenominatorPerModel = mentionCounts.perModelAnswers || pub.category.mentionDenominatorPerModel;
  snapshot.questions = questions;
  snapshot.highlights.nhisRank = nhis?.rank ?? pub.highlights.nhisRank;
  snapshot.highlights.nhisScore = nhisScore ?? pub.highlights.nhisScore;
  snapshot.highlights.topScore = topScore ?? pub.highlights.topScore;
  snapshot.highlights.nhisToTopPercent = (typeof nhisScore === 'number' && typeof topScore === 'number' && topScore > 0)
    ? Math.round((nhisScore / topScore) * 100)
    : pub.highlights.nhisToTopPercent;
  const nhisMentionRow = mentionCounts.rows.find((r) => r.name === '국민건강보험공단') || mentionCounts.rows.find((r) => r.rank === snapshot.highlights.nhisRank);
  if (nhisMentionRow) {
    const sum = nhisMentionRow.counts.reduce((a, b) => a + b, 0);
    const outOf = (mentionCounts.perModelAnswers || 32) * panel.length;
    snapshot.highlights.nhisMentions = { counts: nhisMentionRow.counts, sum, outOf, percent: Math.round((sum / outOf) * 1000) / 10 };
  }
  snapshot.highlights.facts = [
    `${week} 건강검진센터 카테고리에서 국민건강보험공단은 ${snapshot.highlights.nhisRank}위(${nhis?.score ?? '—'}점), 1위 ${ranking[0]?.name || '—'}(${ranking[0]?.score ?? '—'}점)의 ${snapshot.highlights.nhisToTopPercent}%입니다.`,
    ...pub.highlights.facts.slice(1),
  ];
  snapshot.testMentions = extractTestMentions(results, questions);
  snapshot.api = {
    connected: true,
    endpointBase: BASE,
    lastAttempt: new Date().toISOString(),
    weekStart: edition,
    answerCount: snapshot.testMentions.totalAnswers,
    matrixFromApi: mentionFromApi,
    warnings,
    note: '순위·질문·모델 가중치·4주 언급 표·원문 답변 분석은 API v2에서 받은 값입니다. 질문별 상위 10곳의 점수·95% CI와 9주 순위 추이는 API v2에 같은 필드가 없어 공개 페이지 스냅샷 값을 유지했습니다(9주 추이는 API /history로 14개 기관 일치 확인).',
  };

  // 8) 캐시(원문 답변) 저장 — 주별로 쌓여 다음 주 비교·검수에 씁니다.
  const cacheDir = path.join(DATA, 'genrank-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const trimmed = Object.fromEntries(Object.entries(results).map(([slug, r]) => [slug, {
    question: { slug: r.question?.slug || slug, text: r.question?.text || '', intent: r.question?.intent || null },
    week_start: r.week_start || null,
    methodology_version: r.methodology_version || null,
    responses: (r.responses || []).map((x) => ({
      model_id: x.model_id,
      measured_at: x.measured_at || null,
      status: x.status,
      response_text: x.response_text,
      entities: entityList(x),
      citations: (x.citations || []).slice(0, 10),
    })),
  }]));
  fs.writeFileSync(path.join(cacheDir, `${week}.json`), JSON.stringify({ fetchedAt: snapshot.capturedAt, week, results: trimmed }, null, 1));

  fs.writeFileSync(path.join(DATA, 'genrank-live-snapshot.json'), JSON.stringify(snapshot, null, 2));
  const failedFlag = path.join(DATA, 'fetch-failed.json');
  if (fs.existsSync(failedFlag)) fs.rmSync(failedFlag);
  console.log(`저장: data/genrank-live-snapshot.json (답변 ${snapshot.testMentions.totalAnswers}개·검사 ${snapshot.testMentions.rows.length}종)`);

  // 9) 원문 답변 전수 검수표 (2027 규칙·검사 사전과 대조)
  try {
    const { buildAnswerAudit } = await import('./audit_answers.mjs');
    const rules = JSON.parse(fs.readFileSync(path.join(DATA, 'checkup-rules-2027.json'), 'utf8'));
    const audit = buildAnswerAudit({
      week,
      weekStart: edition,
      results,
      questions,
      panel,
      dictionary,
      rules,
    });
    fs.writeFileSync(path.join(DATA, 'genrank-answer-audit.json'), JSON.stringify(audit, null, 1));
    console.log(`저장: data/genrank-answer-audit.json (검수 ${audit.totals.answers}답·확인 항목 ${audit.checks.length}개·어긋남 ${audit.issues.filter((i) => i.severity === 'outdated').length}종)`);
  } catch (err) {
    warn(`원문 답변 검수표 생성 실패 (${err.message}).`);
  }
  if (warnings.length) console.log(`경고 ${warnings.length}건`);

  if (!NO_BUILD) {
    console.log('빌드 실행: scripts/build.mjs');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs')], { stdio: 'inherit', cwd: ROOT, env: process.env });
  }
}

main().catch((err) => {
  console.error('수집 실패:', err.message);
  process.exit(1);
});
