// 2027 국가건강검진 무료 도장 계산 엔진
// 브라우저(src/app.js)와 빌드 스크립트(scripts/build.mjs)가 같은 파일을 씁니다.
// 규칙 데이터: data/checkup-rules-2027.json

export const YEAR = 2027;

export function normalizeProfile(input = {}) {
  let birthYear = Number.parseInt(input.birthYear ?? input.year ?? 1999, 10);
  if (!Number.isFinite(birthYear)) birthYear = 1999;
  birthYear = Math.min(2020, Math.max(1920, birthYear));
  const sex = input.sex === 'm' ? 'm' : 'f';
  const aid = input.aid === 'm' ? 'm' : 'h';
  const low50 = ['yes', 'no'].includes(input.low50) ? input.low50 : 'unknown';
  return {
    birthYear,
    sex,
    aid,
    low50,
    liverHighRisk: Boolean(input.liverHighRisk),
    lungHighRisk: Boolean(input.lungHighRisk),
  };
}

export function sexLabel(sex) {
  return sex === 'm' ? '남성' : '여성';
}

export function aidLabel(aid) {
  return aid === 'm' ? '의료급여' : '건강보험';
}

export function profileKey(p) {
  return `${p.birthYear}-${p.sex}-${p.aid}`;
}

export function sheetPath(p) {
  return `sheet/${profileKey(p)}/`;
}

export function profileFromQuery(search = '') {
  const q = new URLSearchParams(search);
  const out = {};
  if (q.has('y')) out.birthYear = Number.parseInt(q.get('y'), 10);
  if (q.get('s') === 'm' || q.get('s') === 'f') out.sex = q.get('s');
  if (q.get('i') === 'm' || q.get('i') === 'h') out.aid = q.get('i');
  if (q.has('l')) out.low50 = q.get('l');
  if (q.get('liver') === '1') out.liverHighRisk = true;
  if (q.get('lung') === '1') out.lungHighRisk = true;
  return out;
}

export function queryFromProfile(p) {
  const q = new URLSearchParams();
  q.set('y', String(p.birthYear));
  q.set('s', p.sex);
  q.set('i', p.aid);
  if (p.aid === 'h' && p.low50 && p.low50 !== 'unknown') q.set('l', p.low50);
  if (p.liverHighRisk) q.set('liver', '1');
  if (p.lungHighRisk) q.set('lung', '1');
  return q.toString();
}

function inRange(age, [a, b]) {
  return age >= a && age <= b;
}

// 규칙 하나의 연령·성별 조건 판정: 'yes' | 'check' | 'no'
function evalCondition(item, profile, age) {
  const e = item.eligibility || {};
  const sex = profile.sex;

  const wantSex = e.sex === 'female' ? 'f' : e.sex === 'male' ? 'm' : e.sex;
  if (wantSex && wantSex !== 'any' && wantSex !== sex) return 'no';

  // 성별에 따라 시작 연령이 다른 주기 (예: 콜레스테롤 남 24세·여 40세, 4년)
  if (e.sexMod) {
    const rule = e.sexMod.find((r) => (r.sex === 'female' ? 'f' : r.sex === 'male' ? 'm' : r.sex) === sex);
    if (!rule) return 'no';
    if (age < rule.from) return 'no';
    return (age - rule.from) % rule.mod === 0 ? 'yes' : 'no';
  }

  if (e.ages && !e.ages.includes(age)) return 'no';
  if (e.minAge != null && age < e.minAge) return 'no';
  if (e.maxAge != null && age > e.maxAge) return 'no';

  if (e.modYears) {
    const from = e.from ?? e.minAge ?? 0;
    if (age < from) return 'no';
    if ((age - from) % e.modYears !== 0) return 'no';
  }

  if (e.everyYear && e.minAge != null && age < e.minAge) return 'no';
  if (e.everyMonths && e.minAge != null && age < e.minAge) return 'no';

  if (e.cycleRange) {
    const { from, to, modYears } = e.cycleRange;
    if (age >= from && age <= to) {
      return (age - from) % modYears === 0 ? 'yes' : 'no';
    }
    if (!e.checkBands && !e.checkRanges) return 'no';
  }
  if (e.checkBands) {
    for (const band of e.checkBands) if (inRange(age, band)) return 'check';
    return 'no';
  }
  if (e.checkRanges) {
    for (const band of e.checkRanges) if (inRange(age, band)) return 'check';
    return 'no';
  }

  if (e.requires) {
    if (!profile[e.requires]) return 'check';
  }

  return 'yes';
}

function nextGeneralYear(profile) {
  const { birthYear, aid } = profile;
  const parity = birthYear % 2;
  for (let y = YEAR; y <= birthYear + 110; y += 1) {
    if (y % 2 !== parity) continue;
    const age = y - birthYear;
    if (aid === 'm') {
      if ((age >= 20 && age <= 64) || age >= 66) return y;
    } else if (age >= 20) {
      return y;
    }
  }
  return null;
}

export function computeCheckup(rules, rawProfile) {
  const profile = normalizeProfile(rawProfile);
  const { birthYear, sex, aid, low50 } = profile;
  const age = YEAR - birthYear;
  const odd = birthYear % 2 === 1;

  let generalStatus = 'none';
  let programType = null; // 'general' | 'life'
  let generalTarget = false;
  let lifeTarget = false;

  if (age < 20) {
    generalStatus = 'under20';
  } else if (aid === 'm' && age === 65) {
    generalStatus = 'age65';
  } else if (aid === 'm' && age >= 66) {
    generalStatus = odd ? 'life' : 'none';
    lifeTarget = odd;
    programType = lifeTarget ? 'life' : null;
  } else {
    generalStatus = odd ? 'general' : 'none';
    generalTarget = odd;
    programType = generalTarget ? 'general' : null;
  }

  const nextYear = generalTarget || lifeTarget ? YEAR + 2 : nextGeneralYear(profile);

  const items = [];
  for (const item of rules.items) {
    if (item.program === 'general' && !generalTarget) continue;
    if (item.program === 'life' && !lifeTarget) continue;

    const match = evalCondition(item, profile, age);
    if (match === 'no') continue;

    let status = match === 'check' ? 'check' : 'free';
    if (match === 'yes' && item.cost === 'income') {
      if (aid === 'm' || low50 === 'yes') status = 'free';
      else if (low50 === 'no') status = 'partial';
      else status = 'conditional';
    }
    items.push({ item, status });
  }

  const counts = { free: 0, conditional: 0, partial: 0, check: 0 };
  for (const { status } of items) counts[status] += 1;

  const freeNames = items.filter((r) => ['free', 'conditional', 'partial'].includes(r.status)).map((r) => r.item.shortName || r.item.name);
  const checkNames = items.filter((r) => r.status === 'check').map((r) => r.item.shortName || r.item.name);

  let statusHeadline = '';
  if (generalStatus === 'under20') {
    statusHeadline = `2027년에는 아직 국가검진 대상이 아니에요 · 만 ${age}세`;
  } else if (generalStatus === 'age65') {
    statusHeadline = '65세는 지자체 노인 일반건강진단 대상이에요';
  } else if (generalStatus === 'life') {
    statusHeadline = '2027년 의료급여 생애전환기검진 대상입니다 — 홀수년도 출생';
  } else if (generalStatus === 'general') {
    statusHeadline = '2027년 일반건강검진 대상입니다 — 홀수년도 출생';
  } else if (aid === 'm') {
    statusHeadline = `2027년은 생애전환기검진 차례가 아니에요 · 다음 차례 ${nextYear}년`;
  } else {
    statusHeadline = `2027년은 일반검진 차례가 아니에요 · 다음 차례 ${nextYear}년`;
  }

  const notes = [];
  if (age < 50 && generalTarget) {
    notes.push('흉부 X선 검사는 2027년부터 50세 이상만 받아요. 20~49세는 교사·간호사·용접원 등 고위험 직종 70개에 한시적으로만 지원합니다.');
  }
  if (aid === 'h' && !odd && age >= 20) {
    notes.push('직장가입자 중 비사무직은 출생연도와 관계없이 매년 대상이에요. 짝수년도 출생이면 사업장에 본인 대상 여부를 확인하세요.');
    notes.push('2026년 검진을 못 받았다면 2027년에 자동으로 넘어오지 않아요. 공단에 전년도 미수검자 추가신청을 해야 합니다(직장가입자는 사업장에 신청).');
  }
  if (aid === 'm' && age === 65) {
    notes.push('국민건강보험공단 안내상 65세 이상은 노인복지법에 따른 지자체 일반건강진단으로 넘어가고, 66세 이상은 의료급여 생애전환기검진을 받습니다.');
  }
  if (aid === 'm' && age >= 66 && !odd) {
    notes.push('2027년은 짝수년도 출생 차례가 아니에요. 다음 생애전환기검진은 ' + nextYear + '년입니다.');
  }
  if (lifeTarget) {
    notes.push('의료급여 생애전환기검진은 일반검진과 항목이 달라요. 혈압 측정·흉부 X선·혈액·요검사는 들어가지 않습니다.');
  }
  if (items.some((r) => r.status === 'conditional')) {
    notes.push('점선 도장은 건강보험료 하위 50% 이하이거나 의료급여이면 무료, 상위 50%면 검사비의 10%를 내는 항목이에요. 아래에서 하위 50% 여부를 고르면 도장이 바뀝니다.');
  }
  if (aid === 'h' && items.some((r) => r.status === 'partial')) {
    notes.push('지금은 상위 50%로 골라 검사비 10% 부담으로 표시했어요. 의료급여수급권자이거나 하위 50%라면 ‘예’로 바꿔 보세요.');
  }
  if (age >= 40 && !profile.liverHighRisk && !items.some((r) => r.item.eligibility?.requires === 'liverHighRisk')) {
    notes.push('40세 이상이면 간암 고위험군(간경변증·B형간염 항원 양성·C형간염 항체 양성 등)에 해당할 때 6개월마다 간암 검진을 무료 또는 10% 부담으로 받아요.');
  }
  if (age >= 54 && age <= 74 && !profile.lungHighRisk) {
    notes.push('54~74세이면서 30갑년 이상 흡연력이 확인되면 2년마다 저선량 흉부 CT(폐암 검진) 대상이에요.');
  }

  // 전화 예약 문장
  let askText;
  if (freeNames.length > 0) {
    askText = `안녕하세요. 2027년 ${generalStatus === 'life' ? '의료급여 생애전환기검진' : '국가건강검진'} 대상자입니다. ${freeNames.join(', ')}을(를) 받으려고 합니다. 가장 빠른 예약 가능한 날짜와, 국가검진 외에 따로 내야 하는 비용이 있는지 알려 주세요.`;
    if (items.some((r) => r.status === 'conditional' || r.status === 'partial')) {
      askText += ' 건강보험료 하위 50% 본인부담 기준도 함께 확인해 주세요.';
    }
    if (checkNames.length > 0) askText += ` (${checkNames.join(', ')} 대상인지도 확인해 주세요.)`;
  } else if (checkNames.length > 0) {
    askText = `안녕하세요. 2027년 국가건강검진 대상자입니다. ${checkNames.join(', ')} 대상인지 확인해 주세요. 가장 빠른 예약 가능한 날짜도 알려 주세요.`;
  } else if (generalStatus === 'age65') {
    askText = '안녕하세요. 2027년 만 65세입니다. 지자체 노인 일반건강진단을 어디서 어떻게 신청하는지 알려 주세요.';
  } else {
    askText = `안녕하세요. 2027년에는 정기 국가검진 차례가 아니고 ${nextYear}년 차례입니다. ${nextYear}년 검진을 미리 예약할 수 있는지 알려 주세요.`;
  }

  // 검진기관에 보여 줄 항목 이름 (전화 문장과 별도)
  const askShort = askText;

  const sexText = sexLabel(sex);
  const profileText = `${birthYear}년생 ${sexText} · 만 ${age}세 · ${aidLabel(aid)}`;

  // .ics 일정
  const icsEvents = [];
  if (generalTarget || lifeTarget) {
    icsEvents.push({
      uid: `muryo-dojang-${birthYear}-${sex}-${aid}-2027-start@wkahd1746-cmd.github.io`,
      start: '2027-01-04T09:00:00',
      end: '2027-01-04T09:30:00',
      summary: '2027 국가건강검진 예약 전화하기',
      description: `${profileText}. 무료 도장 ${counts.free}개. 검진기간 2027-01-01~12-31. 검진기관 찾기: ${rules.meta.links.findClinic}`,
    });
    icsEvents.push({
      uid: `muryo-dojang-${birthYear}-${sex}-${aid}-2027-late@wkahd1746-cmd.github.io`,
      start: '2027-11-15T09:00:00',
      end: '2027-11-15T09:30:00',
      summary: '2027 국가건강검진 마감 전 마지막 확인',
      description: '검진기간은 2027-12-31까지이고 연장은 없습니다. 아직 안 받았다면 지금 예약하세요.',
    });
  } else if (nextYear) {
    icsEvents.push({
      uid: `muryo-dojang-${birthYear}-${sex}-${aid}-${nextYear}@wkahd1746-cmd.github.io`,
      start: `${nextYear}-01-04T09:00:00`,
      end: `${nextYear}-01-04T09:30:00`,
      summary: `${nextYear} 국가건강검진 차례 알림`,
      description: `${profileText} 기준 다음 국가건강검진 차례는 ${nextYear}년입니다. 검진기간은 ${nextYear}-01-01~12-31.`,
    });
  }
  if (generalStatus === 'age65' && nextYear) {
    icsEvents.push({
      uid: `muryo-dojang-${birthYear}-${sex}-${aid}-${nextYear}@wkahd1746-cmd.github.io`,
      start: `${nextYear}-01-04T09:00:00`,
      end: `${nextYear}-01-04T09:30:00`,
      summary: `${nextYear} 의료급여 생애전환기검진(만 66세) 알림`,
      description: `${profileText} 기준 ${nextYear}년 만 66세에 의료급여 생애전환기검진 대상이 됩니다(출생연도 홀짝).`,
    });
  }

  const stampItems = items.filter((r) => ['free', 'conditional', 'partial'].includes(r.status));

  return {
    year: YEAR,
    profile,
    age,
    odd,
    sexText,
    profileText,
    generalStatus,
    generalTarget,
    lifeTarget,
    programType,
    nextYear,
    items,
    stampItems,
    counts,
    statusHeadline,
    notes,
    askText,
    askShort,
    icsEvents,
    title: `${birthYear}년생 ${sexText} · 2027 국가검진 무료 도장 ${counts.free}개`,
  };
}

export function buildIcs(result, now = new Date('2026-12-24T05:55:00Z')) {
  const pad = (n) => String(n).padStart(2, '0');
  const toLocal = (s) => s.replace(/[-:]/g, '');
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Muryo Dojang//genrank-muryo-dojang//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:무료 도장 - 2027 국가검진',
  ];
  for (const ev of result.icsEvents) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Seoul:${toLocal(ev.start)}`,
      `DTEND;TZID=Asia/Seoul:${toLocal(ev.end)}`,
      `SUMMARY:${esc(ev.summary)}`,
      `DESCRIPTION:${esc(ev.description)}`,
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(ev.summary)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}
