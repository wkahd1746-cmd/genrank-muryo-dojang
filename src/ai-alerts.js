// GenRank.com API v2 48답 검수(audit)·집계(snapshot) → 내 검진표 행별 AI 경고
// 브라우저(src/app.js)와 빌드(scripts/build.mjs)가 같이 씁니다.
// 여기 나오는 숫자는 전부 data/genrank-live-snapshot.json · data/genrank-answer-audit.json
// 에서 계산합니다. 문구에 숫자를 직접 박지 않습니다.

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

function unique(arr) {
  return [...new Set(arr)];
}

function emptyContext(snapshot) {
  const week = snapshot?.week || '';
  const edition = snapshot?.edition || '';
  return {
    enabled: false,
    week,
    edition,
    total: 0,
    weekLink: null,
    ruleAlerts: {},
    statusAlerts: [],
    explore: [],
    byId: {},
  };
}

export function createAiContext(snapshot, audit) {
  const enabled = Boolean(
    snapshot &&
      snapshot.apiConnected &&
      snapshot.testMentions &&
      Array.isArray(snapshot.testMentions.rows) &&
      audit &&
      Array.isArray(audit.rows) &&
      audit.rows.length &&
      Array.isArray(audit.issues) &&
      snapshot.questions &&
      snapshot.questions.length,
  );
  if (!enabled) return emptyContext(snapshot);

  const week = snapshot.week;
  const edition = snapshot.edition;
  const total = snapshot.testMentions.totalAnswers;
  const qList = snapshot.questions;
  const qBySlug = new Map(qList.map((q, i) => [q.slug, { ...q, no: i + 1 }]));
  const rows = audit.rows;
  const issues = new Map(audit.issues.map((i) => [i.id, i]));
  const tm = snapshot.testMentions;
  const tmRows = new Map((tm.rows || []).map((r) => [r.id, r]));
  const zeroTests = Array.isArray(tm.zeroTests) ? tm.zeroTests : [];
  const byId = new Map((tm.rows || []).map((r) => [r.id, r]));

  const weekLink = snapshot.category?.weekUrl
    ? { href: snapshot.category.weekUrl, label: `${week}주차`, kind: 'week' }
    : null;

  const qLink = (slug) => {
    const q = qBySlug.get(slug);
    if (!q || !q.url) return null;
    return { href: q.url, label: `Q${q.no}`, title: q.text, kind: 'question', slug: q.slug };
  };
  const qFromTm = (id) => {
    const r = tmRows.get(id);
    return r?.example?.question ? qLink(r.example.question) : null;
  };
  const flagRows = (flag) => rows.filter((r) => Array.isArray(r.flags) && r.flags.includes(flag));
  const flagCount = (flag) => flagRows(flag).length;
  const flagLinks = (flag) =>
    unique(flagRows(flag).map((r) => r.qslug))
      .map(qLink)
      .filter(Boolean);
  const issue = (id) => issues.get(id) || null;
  const trow = (id) => tmRows.get(id) || null;
  const tcount = (id) => trow(id)?.answers ?? 0;
  const zero = (name) => zeroTests.includes(name);
  const zeroCount = (name, id) => (zero(name) ? 0 : tcount(id || name));
  const clean = (links) => links.filter((l) => l && l.href);

  const R = {};
  const add = (slugs, alert) => {
    for (const s of Array.isArray(slugs) ? slugs : [slugs]) R[s] = alert;
  };

  // 1) 일반검진 공통 — AI가 국가검진·공단 경로를 말하지 않은 답 24/48
  const noNat = issue('no-national');
  if (noNat) {
    const lookup = flagCount('lookup-route');
    const q7 = qLink('health-checkup-best-brain-heart');
    const alert = {
      tag: 'AI 누락',
      tone: 'warn',
      short: `AI ${total}답 중 ${noNat.count}답이 국가검진·공단 경로를 말하지 않음`,
      detail: `AI ${total}답 중 ${noNat.count}답(${pct(noNat.count, total)}%)이 국가검진·공단·출생연도를 한 번도 말하지 않았고, 공단 조회 경로를 알려준 답은 ${lookup}답뿐입니다.`,
      links: clean([q7, weekLink]),
      ask: null,
    };
    add(['국가-일반검진-공통', '의료급여-생애전환기-공통'], alert);
  }

  // 2) 흉부 X선 — 2027년 50세 이상 개편을 말한 답 0/48, 50세 기준 없는 답 2/48
  const chest = issue('chest-xray-2027');
  if (chest) {
    const age50 = flagCount('chest-age50');
    add('국가-흉부방사선검사', {
      tag: 'AI 주의',
      tone: 'warn',
      short: `AI ${total}답 중 ${chest.count}답이 50세 기준 누락 · 50세 이상 변경 안내 ${age50}답`,
      detail: `AI ${total}답 중 ${chest.count}답이 흉부 X선을 50세 기준 없이 기본 국가검진 항목으로 말했습니다. 2027년 50세 이상 변경을 말한 답은 ${age50}답입니다.`,
      links: flagLinks('chest-xray-2027'),
      ask: (r) =>
        r.age < 50
          ? '2027년부터 흉부 X선은 50세 이상만 국가검진 대상이라던데, 제 나이는 고위험 직종 한시 지원 외에는 해당이 없는지 확인해 주세요.'
          : null,
    });
  }

  // 3) 대장암 검진 — 대장내시경 16답 vs 무료 분변잠혈 0답
  const colon = trow('대장내시경');
  if (colon) {
    const fit = trow('분변잠혈');
    const fitN = zero('분변잠혈검사') ? 0 : fit ? fit.answers : 0;
    add('국가-대장암검진', {
      tag: 'AI 주의',
      tone: 'warn',
      short: `AI가 대장내시경을 ${colon.answers}답 말할 때 무료 1차 분변잠혈검사는 ${fitN}답`,
      detail: `대장암 검진은 50세 이상 매년 1차 분변잠혈검사가 무료이고 양성일 때만 대장내시경으로 이어집니다. AI ${total}답 중 대장내시경을 말한 답은 ${colon.answers}답이지만 분변잠혈검사를 말한 답은 ${fitN}답입니다.`,
      links: flagLinks('colonoscopy'),
      ask: '대장암 검진은 대장내시경을 바로 받는 게 아니라 1차 무료 분변잠혈검사부터 받고 양성일 때 대장내시경으로 이어지는지 알려 주세요.',
    });
  }

  // 4) 자궁경부암 검진 — '자궁경부암 검진' 0답, '자궁경부' 언급 2답
  const cerv = flagCount('cervical');
  add('국가-자궁경부암검진', {
    tag: 'AI 누락',
    tone: 'warn',
    short: `AI ${total}답에서 '자궁경부암 검진' ${zeroCount('자궁경부암 검진', '자궁경부암검진')}답 · 자궁경부 언급 ${cerv}답뿐`,
    detail: `AI ${total}답에서 사전 기준 '자궁경부암 검진'을 말한 답은 ${zeroCount('자궁경부암 검진', '자궁경부암검진')}답이고, '자궁경부'라는 말이 나온 답도 ${cerv}답뿐입니다.`,
    links: flagLinks('cervical'),
    ask: '국가검진 자궁경부암 세포검사가 무료로 포함되는지 확인해 주세요.',
  });

  // 5) 위암 검진 — 위내시경 19답, 수면내시경 15답 중 6답 비용 별도 누락
  const wi = trow('위내시경');
  const sleep = issue('sleep-cost');
  if (wi && sleep) {
    add('국가-위암검진', {
      tag: 'AI 주의',
      tone: 'warn',
      short: `AI가 위내시경을 ${wi.answers}답 말함 · 수면내시경 ${sleep.of}답 중 ${sleep.count}답이 비용 별도 누락`,
      detail: `AI ${total}답 중 ${wi.answers}답이 위내시경을 말했고, 수면내시경을 말한 ${sleep.of}답 중 ${sleep.count}답은 수면(진정) 비용이 별도·비급여라는 점을 말하지 않았습니다.`,
      links: flagLinks('sleep-no-cost'),
      ask: '수면내시경으로 받을 때 국가검진 위내시경과 별도로 수면(진정) 비용이 얼마인지 알려 주세요.',
    });
  }

  // 6) 유방암 검진 — 유방촬영술 1답·유방초음파 1답, '유방암 검진' 0답
  const ub = trow('유방촬영');
  const ubU = trow('유방초음파');
  if (ub) {
    const qs = unique([ub.example?.question, ubU?.example?.question].filter(Boolean)).map(qLink);
    add('국가-유방암검진', {
      tag: 'AI 누락',
      tone: 'warn',
      short: `AI ${total}답 중 유방촬영술 ${ub.answers}답·유방초음파 ${ub ? ubU?.answers ?? 0 : 0}답 · '유방암 검진' ${zeroCount('유방암 검진', '유방암검진')}답`,
      detail: `AI ${total}답 중 유방촬영술을 말한 답은 ${ub.answers}답, 유방초음파는 ${ubU?.answers ?? 0}답이고 '유방암 검진'은 ${zeroCount('유방암 검진', '유방암검진')}답이었습니다.`,
      links: clean(qs),
      ask: '국가검진 유방암 검진(유방촬영술)이 무료 또는 검사비 10% 부담인지 확인해 주세요.',
    });
  }

  // 7) 간암 검진 — 간초음파 1답, '간암 검진' 0답
  const liver = trow('간초음파');
  if (liver) {
    add('국가-간암검진', {
      tag: 'AI 누락',
      tone: 'warn',
      short: `AI ${total}답 중 간초음파 ${liver.answers}답 · '간암 검진' ${zeroCount('간암 검진', '간암검진')}답`,
      detail: `AI ${total}답 중 간초음파를 말한 답은 ${liver.answers}답, '간암 검진'은 ${zeroCount('간암 검진', '간암검진')}답이었습니다.`,
      links: clean([qFromTm('간초음파')]),
      ask: (r) =>
        r.profile.liverHighRisk
          ? '간암 고위험군일 때 6개월마다 간초음파·혈청 알파태아단백을 무료 또는 10%로 받을 수 있는지 확인해 주세요.'
          : null,
    });
  }

  // 8) 폐암 검진 — 저선량 흉부 CT 2답, '폐암 검진' 0답
  const ldct = trow('저선량CT');
  if (ldct) {
    add('국가-폐암검진', {
      tag: 'AI 누락',
      tone: 'warn',
      short: `AI ${total}답 중 저선량 흉부 CT ${ldct.answers}답 · '폐암 검진' ${zeroCount('폐암 검진', '폐암검진')}답`,
      detail: `AI ${total}답 중 저선량 흉부 CT를 말한 답은 ${ldct.answers}답, '폐암 검진'은 ${zeroCount('폐암 검진', '폐암검진')}답이었습니다.`,
      links: clean([qFromTm('저선량CT')]),
      ask: (r) =>
        r.profile.lungHighRisk
          ? '폐암 고위험군이면 2년마다 저선량 흉부 CT가 무료 또는 10% 부담인지 확인해 주세요.'
          : null,
    });
  }

  // 9) 골밀도 — '골밀도 검사' 0답
  add(['국가-골밀도검사', '의료급여-생애전환기-골밀도'], {
    tag: 'AI 누락',
    tone: 'info',
    short: `AI ${total}답에서 '골밀도 검사' ${zeroCount('골밀도 검사', '골밀도')}답`,
    detail: `AI ${total}답을 사전 v2로 세면 '골밀도 검사'를 말한 답은 ${zeroCount('골밀도 검사', '골밀도')}답입니다.`,
    links: clean([weekLink]),
    ask: '골밀도 검사가 올해 무료 대상인지 확인해 주세요.',
  });

  // 10) 폐기능 — 1답
  const pf = trow('폐기능');
  if (pf) {
    add(['국가-폐기능검사', '의료급여-생애전환기-폐기능'], {
      tag: 'AI 누락',
      tone: 'info',
      short: `AI ${total}답 중 폐기능 검사를 말한 답은 ${pf.answers}답`,
      detail: `AI ${total}답 중 폐기능 검사를 말한 답은 ${pf.answers}답입니다.`,
      links: clean([qFromTm('폐기능')]),
      ask: '폐기능 검사가 올해 무료 대상인지 확인해 주세요.',
    });
  }

  // 11) B형·C형간염 — 0답
  if (zero('B형간염 검사') || trow('B형간염')) {
    add('국가-B형간염검사', {
      tag: 'AI 누락',
      tone: 'info',
      short: `AI ${total}답에서 'B형간염 검사' ${zeroCount('B형간염 검사', 'B형간염')}답`,
      detail: `AI ${total}답을 사전 v2로 세면 'B형간염 검사'를 말한 답은 ${zeroCount('B형간염 검사', 'B형간염')}답입니다.`,
      links: clean([weekLink]),
      ask: 'B형간염 검사가 올해 무료 대상인지 확인해 주세요.',
    });
  }
  if (zero('C형간염 검사') || trow('C형간염')) {
    add('국가-C형간염검사', {
      tag: 'AI 누락',
      tone: 'info',
      short: `AI ${total}답에서 'C형간염 검사' ${zeroCount('C형간염 검사', 'C형간염')}답`,
      detail: `AI ${total}답을 사전 v2로 세면 'C형간염 검사'를 말한 답은 ${zeroCount('C형간염 검사', 'C형간염')}답입니다.`,
      links: clean([weekLink]),
      ask: 'C형간염 검사가 올해 무료 대상인지 확인해 주세요.',
    });
  }

  // 상태 줄: 2027년 홀수년도 기준을 말한 답 0/48, 2026년(짝수년도) 안내 2/48
  const parity = issue('parity-2026');
  const parity2027 = flagCount('parity-2027');
  const statusAlerts = parity
    ? [
        {
          tag: 'AI 주의',
          tone: 'warn',
          short: `AI ${total}답 중 ${parity.count}답이 2026년(짝수년도) 기준 안내 · 2027년 기준 ${parity2027}답`,
          detail: parity.basis,
          links: flagLinks('parity-2026'),
          ask: null,
        },
      ]
    : [];

  // AI가 많이 말한 비급여(국가검진 밖) 검사 — 홈 AI 요약 카드에 씁니다.
  const explore = (tm.rows || [])
    .filter((r) => ['paid', 'paid_addon', 'paid_general'].includes(r.kind))
    .slice(0, 6)
    .map((r) => ({ id: r.id, name: r.name, answers: r.answers, kindLabel: r.kindLabel || r.kind }));

  return {
    enabled: true,
    week,
    edition,
    total,
    weekLink,
    ruleAlerts: R,
    statusAlerts,
    explore,
    byId,
  };
}

function revisitFor(result, week, edition) {
  const y = result.nextYear;
  if (result.generalStatus === 'under20') {
    return {
      kind: 'under20',
      heading: `${y}년 첫 국가검진 — 그때 다시 확인`,
      lines: [
        `20세가 되는 ${y}년 1월 4일 알림을 캘린더(.ics)에 저장했어요.`,
        `2027년 기준 흉부 X선 50세 이상, 2028년 대장암 45세 개편(시행 목표)처럼 기준이 바뀝니다. 지금 화면의 GenRank.com ${week}주 AI 48답은 매주 월요일 07:00 KST에 새로 받습니다.`,
      ],
    };
  }
  if (result.generalStatus === 'age65') {
    return {
      kind: 'next',
      heading: `${y}년 만 66세 생애전환기검진 — 그때 다시 확인`,
      lines: [
        `${y}년 1월 4일 알림을 캘린더(.ics)에 저장했어요.`,
        '66세 이상 의료급여 생애전환기검진은 일반검진과 항목이 달라요. GenRank.com AI 순위·48답은 매주 월요일 07:00 KST에 새로 받습니다.',
      ],
    };
  }
  if (result.generalTarget || result.lifeTarget) {
    return {
      kind: 'target',
      heading: '2027년 11월 15일 마감 전 다시 확인하세요',
      lines: [
        '캘린더(.ics)에 2027-01-04 예약 전화와 2027-11-15 마감 전 알림을 넣어 두었어요.',
        `GenRank.com AI 48답·순위는 매주 월요일 07:00 KST에 자동으로 갱신됩니다(지금 ${week}주 · ${edition} 에디션).`,
      ],
    };
  }
  return {
    kind: 'next',
    heading: `다음 차례 ${y}년 — 그때 다시 확인하세요`,
    lines: [
      `${y}년 1월 4일 알림을 캘린더(.ics)에 저장했어요.`,
      '2028년 대장암 검진을 45세부터 10년 주기 대장내시경으로 바꾸는 개편(제5차 암관리종합계획, 2028년 시행 목표)이 예고되어 있어 그때 기준이 달라집니다.',
      `내년에 달라지는 국가검진 기준: 2027년 흉부 X선 50세 이상 → 2028년 대장암 45세 시작(목표). GenRank.com ${week}주 AI 48답은 매주 월요일 07:00 KST에 새로 받습니다.`,
    ],
  };
}

// 검진표 결과에 AI 48답 경고·전화 확인 문장·재방문 훅을 붙입니다.
export function attachAi(result, ctx) {
  const week = ctx?.week || '';
  const edition = ctx?.edition || '';
  const revisit = revisitFor(result, week, edition);

  if (!ctx || !ctx.enabled) {
    return {
      ...result,
      ai: { enabled: false, count: 0, week, edition, statusAlerts: [], byRule: {}, explore: [], revisit },
    };
  }

  const byRule = {};
  let count = 0;
  const askExtras = [];
  const defaultAlert = ctx.weekLink
    ? {
        tag: 'AI 48답',
        tone: 'muted',
        short: '사전 대조 항목 아님',
        detail: '이 검사 이름은 data/dictionary.json 사전 31종에 없어 AI 48답 검사 이름 집계에 들어가지 않았습니다. 원문 48답 전체는 GenRank.com 측정 주 페이지에서 볼 수 있습니다.',
        links: [ctx.weekLink],
        ask: null,
      }
    : null;

  const items = result.items.map((entry) => {
    const specific = ctx.ruleAlerts[entry.item.slug] || null;
    if (specific) {
      byRule[entry.item.slug] = specific;
      count += 1;
      const ask = typeof specific.ask === 'function' ? specific.ask(result) : specific.ask;
      if (ask && !askExtras.includes(ask)) askExtras.push(ask);
      return { ...entry, ai: specific };
    }
    return defaultAlert ? { ...entry, ai: defaultAlert } : entry;
  });

  const statusAlerts = result.age >= 20 ? ctx.statusAlerts : [];
  count += statusAlerts.length;

  const askText = askExtras.length ? `${result.askText} ${askExtras.join(' ')}` : result.askText;

  return {
    ...result,
    items,
    askText,
    ai: {
      enabled: true,
      count,
      week,
      edition,
      total: ctx.total,
      statusAlerts,
      byRule,
      explore: ctx.explore || [],
      revisit,
    },
  };
}

export function aiTrapSummary(ctx) {
  if (!ctx || !ctx.enabled) return [];
  const a = ctx.ruleAlerts;
  return ['국가-대장암검진', '국가-위암검진', '국가-흉부방사선검사']
    .map((slug) => a[slug])
    .filter(Boolean);
}
