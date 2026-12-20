/* 실업급여 계산기(unemployment-benefit/index.html) 로직 검증
 * - 페이지에 실제로 들어가는 인라인 스크립트를 그대로 추출해 최소 DOM 스텁 위에서 실행한다.
 * - 구직급여 일액·소정급여일수(기존 검수 통과 로직)와
 *   수급 일정(대기기간·차수별 실업인정일·예상 입금일·재취업활동 횟수) 계산을 함께 확인한다.
 *
 *   node tests/unemployment-run.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "unemployment-benefit/index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const mainScript = scripts.sort((a, b) => b.length - a.length)[0];
if (!mainScript || !/buildBenefitSchedule/.test(mainScript)) {
  console.error("FAIL  페이지에서 메인 스크립트를 찾지 못했습니다.");
  process.exit(1);
}

function makeClassList() {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    contains: (c) => set.has(c)
  };
}

function makeEl(id) {
  const listeners = {};
  return {
    id,
    value: "",
    textContent: "",
    innerHTML: "",
    checked: false,
    min: "",
    style: {},
    classList: makeClassList(),
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    dispatch: (type, ev) => (listeners[type] || []).forEach((fn) => fn(ev || { preventDefault() {} })),
    click: () => (listeners.click || []).forEach((fn) => fn({ preventDefault() {} }))
  };
}

const els = {};
const doc = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelectorAll: (selector) => {
    if (selector === 'input[name="resignReason"]:checked') return [];
    if (selector === 'input[name="resignReason"]') return [];
    return [];
  }
};

// HTML의 초기값과 같은 상태로 맞춘다.
doc.getElementById("separationYear").value = "2026";
doc.getElementById("dailyHours").value = "8";
doc.getElementById("wageInput").value = "112000";
doc.getElementById("ageInput").value = "35";
doc.getElementById("insuredPeriod").value = "y1_3";
doc.getElementById("insuredYearsInput").value = "";
doc.getElementById("isDisabled").checked = false;
doc.getElementById("retireDate").value = "";
doc.getElementById("applyDate").value = "";

const sandbox = { window: {}, document: doc, console };
sandbox.window.document = doc;
vm.createContext(sandbox);
// const 선언은 vm 전역 객체에 붙지 않으므로 검증용으로 명시적으로 노출한다.
vm.runInContext(
  mainScript + "\n;globalThis.__EXPORTS = { BENEFIT_CONSTANTS, buildBenefitSchedule, getActivityGuide, ymdStr, ymdWithDow, addMonthsUtc, collectHolidayOverlaps, parseYmd };",
  sandbox,
  { filename: "unemployment-benefit/index.html" }
);
Object.assign(sandbox, sandbox.__EXPORTS);

const $ = (id) => doc.getElementById(id);
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log(`PASS  ${name}${detail ? " → " + detail : ""}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? " → " + detail : ""}`);
  }
}

/* ── 1. 구직급여 일액 계산 ── */
const C = sandbox.BENEFIT_CONSTANTS;
const d1 = C.calcDailyBenefit(112000, 8, "2026");
check("2026 · 1일 평균임금 112,000원 · 8시간 → 67,200원(60%)", d1.finalDaily === 67200 && d1.appliedRule === "평균임금 60%", JSON.stringify(d1));

const d2 = C.calcDailyBenefit(300000, 8, "2026");
check("2026 · 상한액 68,100원 적용", d2.finalDaily === 68100 && d2.appliedRule === "상한액 적용", JSON.stringify(d2));

const d3 = C.calcDailyBenefit(50000, 8, "2026");
check("2026 · 하한액 66,048원 적용", d3.finalDaily === 66048 && d3.appliedRule === "하한액 적용", JSON.stringify(d3));

const d4 = C.calcDailyBenefit(40000, 4, "2026");
check("2026 · 4시간 소정근로 하한액 33,024원", d4.finalDaily === 33024 && d4.effectiveHours === 4, JSON.stringify(d4));

const d5 = C.calcDailyBenefit(112000, 8, "2027");
check("2027 · 하한 68,480원이 현행 상한 68,100원보다 높아 하한 우선", d5.finalDaily === 68480 && d5.appliedRule === "하한액 적용", JSON.stringify(d5));

const d6 = C.calcDailyBenefit(112000, 2, "2026");
const d7 = C.calcDailyBenefit(112000, 12, "2026");
check("소정근로시간 4~8시간 보정(2시간→4시간, 12시간→8시간)", d6.effectiveHours === 4 && d7.effectiveHours === 8, `${d6.effectiveHours}/${d7.effectiveHours}`);

/* ── 2. 소정급여일수 표 ── */
check("기간 구간 경계 매핑", C.resolvePeriodKey(0.5) === "lt1" && C.resolvePeriodKey(1) === "y1_3" && C.resolvePeriodKey(3) === "y3_5" && C.resolvePeriodKey(5) === "y5_10" && C.resolvePeriodKey(10) === "ge10");
const D = C.durationDays;
check("소정급여일수 120~270일 표", D.under50.lt1 === 120 && D.under50.ge10 === 240 && D.over50OrDisabled.lt1 === 120 && D.over50OrDisabled.y1_3 === 180 && D.over50OrDisabled.ge10 === 270);

/* ── 3. 수급 일정 계산 ── */
const B = sandbox.buildBenefitSchedule;
const ymdList = (r) => r.rounds.map((x) => sandbox.ymdStr(x.date)).join(",");

// 신청일 2026-12-21(월) · 소정 120일
const s1 = B("2026-12-18", "2026-12-21", 120);
check("일정 기본: 대기기간 7일(12-21~12-27), 지급 시작 12-28", s1.ok && sandbox.ymdStr(s1.waitStart) === "2026-12-21" && sandbox.ymdStr(s1.waitEnd) === "2026-12-27" && sandbox.ymdStr(s1.payStart) === "2026-12-28");
check("1차 실업인정일 = 신청일 + 14일 (2027-01-04 월)", sandbox.ymdStr(s1.rounds[0].date) === "2027-01-04" && s1.rounds[0].grantedDays === 8);
check("120일 → 총 5회차(8 + 28×4)", s1.rounds.length === 5 && ymdList(s1) === "2027-01-04,2027-02-01,2027-03-01,2027-03-29,2027-04-26", ymdList(s1));
check("예상 입금일 = 실업인정일 다음 영업일", sandbox.ymdStr(s1.rounds[0].depositDate) === "2027-01-05" && sandbox.ymdStr(s1.rounds[4].depositDate) === "2027-04-27");
check("재취업활동 횟수 최신 1350 기준: 1차 교육 / 2~3차 4주 1회 / 4~7차 4주 2회(+4차 출석) / 8차~ 1주 1회 구직활동만", sandbox.getActivityGuide(1).includes("교육") && sandbox.getActivityGuide(2).startsWith("4주 1회") && sandbox.getActivityGuide(3).startsWith("4주 1회") && sandbox.getActivityGuide(4).startsWith("4주 2회") && sandbox.getActivityGuide(4).includes("4차 출석") && sandbox.getActivityGuide(5).startsWith("4주 2회") && sandbox.getActivityGuide(7).startsWith("4주 2회") && sandbox.getActivityGuide(8).includes("1주 1회") && sandbox.getActivityGuide(8).includes("구직활동만"), [1, 2, 3, 4, 5, 7, 8].map((n) => `${n}:${sandbox.getActivityGuide(n).slice(0, 10)}`).join(" | "));

// 150일 → 8 + 28×5 = 148, 7차 잔여 2일
const s2 = B("2026-12-18", "2026-12-21", 150);
const last2 = s2.rounds[s2.rounds.length - 1];
check("150일 → 7회차, 마지막 회차 잔여 2일", s2.rounds.length === 7 && last2.grantedDays === 2 && last2.cumulativeDays === 150, `${s2.rounds.length}회차/${last2.grantedDays}일`);

// 270일 → 1차 8 + 2~10차 28×9 = 260, 11차 잔여 10일
const s3 = B("2026-12-18", "2026-12-21", 270);
const last3 = s3.rounds[s3.rounds.length - 1];
check("270일 → 11회차, 마지막 회차 잔여 10일", s3.rounds.length === 11 && last3.grantedDays === 10 && last3.cumulativeDays === 270, `${s3.rounds.length}회차/${last3.grantedDays}일`);

// 주말 조정: 신청일 2026-12-19(토) → 1차 기준 2027-01-02(토) → 2027-01-04(월)
const s4 = B("2026-12-18", "2026-12-19", 120);
check("실업인정일이 토요일이면 다음 월요일로 조정", s4.ok && s4.rounds[0].adjusted === true && sandbox.ymdStr(s4.rounds[0].nominalDate) === "2027-01-02" && sandbox.ymdStr(s4.rounds[0].date) === "2027-01-04", ymdList(s4));
check("주말 조정으로 늘어난 인정대상일 반영", s4.rounds[0].grantedDays === 10 && sandbox.ymdStr(s4.rounds[0].periodStart) === "2026-12-26", `${s4.rounds[0].grantedDays}일`);

// 금요일 실업인정일 → 예상 입금일은 주말을 건너 다음 월요일
const s4b = B("2026-12-24", "2026-12-25", 120);
check("금요일 실업인정일이면 예상 입금일이 다음 주 월요일", sandbox.ymdStr(s4b.rounds[0].date) === "2027-01-08" && sandbox.ymdStr(s4b.rounds[0].depositDate) === "2027-01-11", sandbox.ymdStr(s4b.rounds[0].depositDate));

// 신청일 미입력: 퇴사일 다음 날(주말이면 다음 월요일)
const s5 = B("2026-12-18", "", 120);
check("신청일 미입력 → 퇴사일 다음 날(12-19 토)을 다음 월요일(12-21)로 가정", s5.ok && s5.applyAssumed === true && s5.applyShifted === true && sandbox.ymdStr(s5.applyDate) === "2026-12-21");
const s6 = B("2026-12-17", "", 120);
check("신청일 미입력 → 퇴사일 다음 날이 평일이면 그대로(12-18)", s6.ok && s6.applyAssumed === true && s6.applyShifted === false && sandbox.ymdStr(s6.applyDate) === "2026-12-18");

// 입력 가드
const s7 = B("2026-12-18", "2026-12-18", 120);
check("신청일이 퇴사일 당일이면 오류 안내", s7.ok === false && s7.reason.includes("다음 날"));
const s8 = B("", "2026-12-21", 120);
check("퇴사일 미입력이면 오류 안내", s8.ok === false);

/* ── 3-1. 12개월 달력 마감(말일 보정·윤년) 및 절단 ── */
const A = sandbox.addMonthsUtc;
const P = sandbox.parseYmd;
const ymdOf = (dt) => sandbox.ymdStr(dt);
check("달력 12개월 만료일: 2025-01-01→2026-01-01 · 2024-02-29→2025-02-28(말일 보정) · 2023-03-01→2024-03-01 · 2023-02-28→2024-02-28", ymdOf(A(P("2025-01-01"), 12)) === "2026-01-01" && ymdOf(A(P("2024-02-29"), 12)) === "2025-02-28" && ymdOf(A(P("2023-03-01"), 12)) === "2024-03-01" && ymdOf(A(P("2023-02-28"), 12)) === "2024-02-28", [ymdOf(A(P("2025-01-01"), 12)), ymdOf(A(P("2024-02-29"), 12)), ymdOf(A(P("2023-03-01"), 12)), ymdOf(A(P("2023-02-28"), 12))].join(", "));

// 뮤즈 픽스처 ③: 이직 2025-01-01 · 신청 2025-12-01 · 소정 270일 → 만료 2026-01-01에서 절단
const s9 = B("2025-01-01", "2025-12-01", 270);
check("12개월 절단: 만료일 2026-01-01 · 실제 수급 가능 25일 · 소멸 245일 · 2회차에서 절단", s9.ok && ymdOf(s9.expiryDate) === "2026-01-01" && s9.truncated === true && s9.payableDays === 25 && s9.expiredDays === 245 && s9.rounds.length === 2, `${ymdOf(s9.expiryDate)} / ${s9.rounds.length}회차 / 지급 ${s9.payableDays}일 / 소멸 ${s9.expiredDays}일`);
check("12개월 절단: 1차 8일(2025-12-15) + 2차 17일(2025-12-16~2026-01-01 만료일 절단) 이후 3차 없음", s9.rounds[0].grantedDays === 8 && ymdOf(s9.rounds[0].date) === "2025-12-15" && s9.rounds[1].truncated === true && s9.rounds[1].grantedDays === 17 && ymdOf(s9.rounds[1].periodEnd) === "2026-01-01" && s9.rounds[1].cumulativeDays === 25, s9.rounds.map((r) => `${r.round}차:${r.grantedDays}일(${ymdOf(r.periodStart)}~${ymdOf(r.periodEnd)})`).join(" "));
const sZero = B("2025-01-01", "2026-01-01", 270);
check("12개월 절단: 지급 시작일이 만료일 이후면 수급 가능 0일·차수 0회차", sZero.ok && sZero.rounds.length === 0 && sZero.payableDays === 0 && sZero.expiredDays === 270 && sZero.truncated === true && sZero.payStart > sZero.expiryDate, `${ymdOf(sZero.payStart)} > ${ymdOf(sZero.expiryDate)}`);
const sLeap = B("2024-02-29", "2025-02-03", 270);
check("윤년 이직 2024-02-29 → 만료일 2025-02-28(말일 보정)에서 절단: 1차 8 + 2차 11 = 19일, 소멸 251일", sLeap.ok && ymdOf(sLeap.expiryDate) === "2025-02-28" && sLeap.truncated === true && sLeap.rounds.length === 2 && sLeap.rounds[0].grantedDays === 8 && sLeap.rounds[1].grantedDays === 11 && ymdOf(sLeap.rounds[1].periodEnd) === "2025-02-28" && sLeap.payableDays === 19 && sLeap.expiredDays === 251, `${ymdOf(sLeap.expiryDate)} / ${sLeap.payableDays}일 / 소멸 ${sLeap.expiredDays}일`);

/* ── 3-2. 210일 8차 전환 ── */
const s210 = B("2026-12-18", "2026-12-21", 210);
const r8 = s210.rounds[7];
const r9 = s210.rounds[8];
check("210일 → 9회차(8+28×7+6), 8차·9차 재취업활동 '1주 1회 이상 구직활동만 인정'", s210.rounds.length === 9 && r8.round === 8 && r9.round === 9 && r9.grantedDays === 6 && r9.cumulativeDays === 210 && sandbox.getActivityGuide(8).includes("1주 1회 이상 구직활동만") && sandbox.getActivityGuide(9).includes("1주 1회 이상 구직활동만"), `${s210.rounds.length}회차 / 8차 ${r8.grantedDays}일 / 9차 ${r9.grantedDays}일`);

/* ── 3-3. 주말 조정 총합 검증 ── */
check("주말 조정 총합: 토요일 인정일 1차 10일분이어도 전체 합계 120일(소정급여일수) 이내", s4.rounds[0].grantedDays === 10 && s4.rounds.reduce((a, r) => a + r.grantedDays, 0) === 120 && s4.rounds.every((r) => r.cumulativeDays <= 120), `합계 ${s4.rounds.reduce((a, r) => a + r.grantedDays, 0)}일`);
const allSchedules = [s1, s2, s3, s4, s4b, s5, s6, s9, sZero, sLeap, s210];
check("모든 케이스에서 sum(grantedDays) <= durationDays", allSchedules.every((s) => s.rounds.reduce((a, r) => a + r.grantedDays, 0) <= s.durationDays), allSchedules.map((s) => `${s.rounds.reduce((a, r) => a + r.grantedDays, 0)}/${s.durationDays}`).join(" "));

/* ── 3-4. 공휴일 겹침: 날짜를 이동하지 않고 경고만 ── */
const sHoliday = B("2026-12-17", "2026-12-18", 120);
check("공휴일 2027-01-01 신정 겹침: 1차 인정일을 이동하지 않고 2027-01-01 유지", ymdOf(sHoliday.rounds[0].date) === "2027-01-01" && sHoliday.rounds[0].adjusted === false, ymdOf(sHoliday.rounds[0].date));
const holHits = sandbox.collectHolidayOverlaps(sHoliday);
check("공휴일 겹침 탐지: 2027-01-01 신정 포함", holHits.some((h) => h.ymd === "2027-01-01" && h.name === "신정"), holHits.map((h) => `${h.ymd} ${h.name}`).join(", "));
const sHoliday2 = B("2026-12-18", "2026-12-21", 120);
check("공휴일 2027-03-01 삼일절 겹침: 3차 인정일 이동 없이 유지", ymdOf(sHoliday2.rounds[2].date) === "2027-03-01" && sandbox.collectHolidayOverlaps(sHoliday2).some((h) => h.ymd === "2027-03-01" && h.name === "삼일절"), ymdOf(sHoliday2.rounds[2].date));

/* ── 4. 화면 렌더링 ── */
$("retireDate").value = "2026-12-18";
$("applyDate").value = "2026-12-21";
$("ageInput").value = "35";
$("insuredPeriod").value = "y1_3";
$("wageInput").value = "112000";
$("dailyHours").value = "8";
$("separationYear").value = "2026";
$("retireDate").dispatch("change");

check("화면: 예상 총액 10,080,000원(67,200 × 150일 · 1~3년)", $("resTotalAmount").textContent === "10,080,000원", $("resTotalAmount").textContent);
check("화면: 일정 요약 '총 7회차 · 1차 2027-01-04 (월)'", $("schedSummary").textContent === "총 7회차 · 1차 2027-01-04 (월)", $("schedSummary").textContent);
check("화면: 일정 표 7행 + 입금일 + 활동 안내 렌더링", ($("scheduleTableWrap").innerHTML.match(/<tr>/g) || []).length === 8 && $("scheduleTableWrap").innerHTML.includes("2027-02-01 (월)") && $("scheduleTableWrap").innerHTML.includes("수급자격 안내 교육") && $("scheduleTableWrap").innerHTML.includes("4주 2회 이상") && $("scheduleTableWrap").innerHTML.includes("2027-01-05 (화)"));
check("화면: 안내 문구에 고용센터 지정·예외 단서 포함", $("scheduleNotice").innerHTML.includes("담당자가 지정") && $("scheduleNotice").innerHTML.includes("반복수급자") && $("scheduleNotice").innerHTML.includes("1~3영업일"));
check("화면: 수급기간 만료일 2027-12-18 (토) · 실제 수급 150/150 · 소멸 0일 표시", $("schedExpiry").textContent === "2027-12-18 (토)" && $("schedPayable").textContent === "150일 / 소정 150일" && $("schedExpired").textContent === "0일", `${$("schedExpiry").textContent} / ${$("schedPayable").textContent} / ${$("schedExpired").textContent}`);
check("화면: 일정 표 헤더에 '일반 수급자 기준 · 신청일+14일 가정' 표기", $("scheduleTableWrap").innerHTML.includes("일반 수급자 기준 · 신청일+14일 가정"));
check("화면: 최신 1350 재취업활동 기준(2~3차 4주 1회 · 4~7차 4주 2회 · 8차~ 1주 1회 구직활동만)", $("scheduleNotice").innerHTML.includes("2~3차 4주 1회 이상") && $("scheduleNotice").innerHTML.includes("4~7차 4주 2회 이상") && $("scheduleNotice").innerHTML.includes("8차 이후") && $("scheduleNotice").innerHTML.includes("1주 1회 이상 구직활동만"));
check("화면: 1차 '통상 8일분(주말 조정 시 9~10일분 변동 가능)'·소정급여일수 이내 문구, '영업일 기준 8일분' 제거", $("scheduleNotice").innerHTML.includes("통상 8일분(주말 조정 시 9~10일분 변동 가능") && $("scheduleNotice").innerHTML.includes("소정급여일수를 넘지 않으며") && !$("scheduleNotice").innerHTML.includes("영업일 기준 8일분"));
check("화면: 공휴일 미반영 안내 문구 노출", $("scheduleNotice").innerHTML.includes("공휴일은 자동 반영되지 않아, 실제 실업인정일·입금일은 고용센터 지정 및 은행 영업일 사정에 따라 더 밀릴 수 있습니다."));
check("화면: 신청일을 넣으면 가정 안내가 뜨지 않음", $("scheduleGuardNotice").style.display === "none", $("scheduleGuardNotice").textContent);

// 신청일 비우면 가정 안내
$("applyDate").value = "";
$("applyDate").dispatch("change");
check("화면: 신청일 미입력 시 가정 안내 표시", $("scheduleGuardNotice").style.display === "block" && $("scheduleGuardNotice").textContent.includes("가정"), $("scheduleGuardNotice").textContent);

// 주소 변경 시 연도 자동 동기화 (2027년 퇴사 → 2027 기준)
$("retireDate").value = "2027-01-04";
$("retireDate").dispatch("change");
check("퇴사일을 2027년으로 넣으면 이직연도 2027로 동기화", $("separationYear").value === "2027" && $("resFinalDaily").textContent.includes("68,480원"), $("resFinalDaily").textContent);

// 210일 8차 전환 화면: 만 50세 미만 · 5~10년 = 210일
$("ageInput").value = "35";
$("insuredPeriod").value = "y5_10";
$("retireDate").value = "2026-12-18";
$("applyDate").value = "2026-12-21";
$("retireDate").dispatch("change");
const tbl210 = $("scheduleTableWrap").innerHTML;
const row8Match = tbl210.match(/<tr>(?:(?!<\/tr>)[\s\S])*?<strong>8차<\/strong>[\s\S]*?<\/tr>/);
check("화면 210일: 8차 행 재취업활동이 '1주 1회 이상 구직활동만 인정'으로 전환", !!row8Match && row8Match[0].includes("1주 1회 이상 구직활동만 인정") && (tbl210.match(/<tr>/g) || []).length === 10, row8Match ? row8Match[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140) : "8차 행 없음");

// 12개월 만료 절단 화면: 이직 2025-01-01 · 신청 2025-12-01 · 만 50세 이상·10년 이상 = 270일
$("ageInput").value = "55";
$("insuredPeriod").value = "ge10";
$("retireDate").value = "2025-01-01";
$("applyDate").value = "2025-12-01";
$("retireDate").dispatch("change");
check("화면 절단: 요약 '총 2회차 (만료일 절단) · 1차 2025-12-15 (월)'", $("schedSummary").textContent === "총 2회차 (만료일 절단) · 1차 2025-12-15 (월)", $("schedSummary").textContent);
check("화면 절단: 만료일 2026-01-01 (목) · 실제 수급 25일 / 소정 270일 · 소멸 245일", $("schedExpiry").textContent === "2026-01-01 (목)" && $("schedPayable").textContent === "25일 / 소정 270일" && $("schedExpired").textContent === "245일", `${$("schedExpiry").textContent} / ${$("schedPayable").textContent} / ${$("schedExpired").textContent}`);
check("화면 절단: 표는 2행(3차 이후 없음) + 2차 만료일 절단 표시", ($("scheduleTableWrap").innerHTML.match(/<tr>/g) || []).length === 3 && $("scheduleTableWrap").innerHTML.includes("2026-01-01") && $("scheduleTableWrap").innerHTML.includes("인정대상기간 절단") && !$("scheduleTableWrap").innerHTML.includes("3차"), `tr ${($("scheduleTableWrap").innerHTML.match(/<tr>/g) || []).length}개`);
check("화면 절단: 경고 '수급기간 만료일: 2026-01-01 (이직일 기준 12개월)'·소멸·절단 문구", $("scheduleNotice").innerHTML.includes("수급기간 만료 절단") && $("scheduleNotice").innerHTML.includes("수급기간 만료일: 2026-01-01 (이직일 기준 12개월)") && $("scheduleNotice").innerHTML.includes("소멸") && $("scheduleNotice").innerHTML.includes("245일"));

// 지급 시작일 자체가 만료일 이후 → 0일·0회차
$("applyDate").value = "2026-01-01";
$("applyDate").dispatch("change");
check("화면 0일: 지급 가능 0일·0회차·소멸 270일 + 만료 절단 경고", $("schedSummary").textContent.includes("지급 가능 일수 0일") && $("schedPayable").textContent === "0일 / 소정 270일" && $("schedExpired").textContent === "270일" && $("schedFirst").textContent.includes("만료") && $("scheduleTableWrap").innerHTML.includes("표시할 차수가 없습니다") && $("scheduleNotice").innerHTML.includes("실제 수급 가능 일수 0일") && $("scheduleGuardNotice").textContent.includes("만료일"), `${$("schedSummary").textContent} / ${$("schedExpired").textContent}`);

// 공휴일 겹침 화면: 이직 2026-12-17 · 신청 2026-12-18(금) → 1차 2027-01-01(신정)
$("ageInput").value = "35";
$("insuredPeriod").value = "y1_3";
$("retireDate").value = "2026-12-17";
$("applyDate").value = "2026-12-18";
$("retireDate").dispatch("change");
check("화면 공휴일: 1차 2027-01-01 (금) 신정과 겹쳐도 날짜 이동 없이 그대로 표시", $("schedFirst").textContent === "2027-01-01 (금)" && $("scheduleTableWrap").innerHTML.includes("2027-01-01 (금)") && !$("scheduleTableWrap").innerHTML.includes("주말 조정"), $("schedFirst").textContent);
check("화면 공휴일: 미반영 경고 + '2027-01-01 신정' 겹침 경고 노출", $("scheduleNotice").innerHTML.includes("공휴일은 자동 반영되지 않아, 실제 실업인정일·입금일은 고용센터 지정 및 은행 영업일 사정에 따라 더 밀릴 수 있습니다.") && $("scheduleNotice").innerHTML.includes("2027-01-01 신정") && $("scheduleNotice").innerHTML.includes("임의로 이동하지 않았"));

// 초기화
$("btnScheduleReset").click();
check("일정 날짜 초기화", $("retireDate").value === "" && $("applyDate").value === "" && $("schedSummary").textContent === "퇴사일을 입력하세요" && $("scheduleTableWrap").innerHTML === "");

console.log(fail === 0 ? "\n실업급여 계산·일정 로직 전체 통과" : `\n실업급여 계산·일정 로직 불일치 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
