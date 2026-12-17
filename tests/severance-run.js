/* 퇴직금 계산 엔진 검증 — 8케이스
 * 기대값은 tests/severance_reference.py(Python 독립 구현)로 산출하고,
 * 핵심 케이스(2·3·4)는 손계산으로 다시 확인했다.
 *
 *   node tests/severance-run.js
 */
const { calculateSeverance } = require("../assets/severance-engine.js");

const cases = [
  {
    name: "1) 1년 미만 — 퇴직금 0원",
    input: { hireDate: "2025-06-01", retireDate: "2026-03-31", weeklyHours: 40, pay3M: 9000000 },
    expect: { eligible: false, serviceDays: 304, periodDays: 90, dailyAverage: 100000, severance: 0 }
  },
  {
    name: "2) 딱 1년(365일) — 30일분",
    input: { hireDate: "2025-01-01", retireDate: "2025-12-31", weeklyHours: 40, pay3M: 9000000 },
    expect: {
      eligible: true, serviceDays: 365, periodDays: 92,
      periodStart: "2025-09-30", periodEnd: "2025-12-30",
      dailyAverage: 97826.09, severance: 2934783
    }
  },
  {
    name: "3) 3년+ — 상여금·연차수당 3/12 가산",
    input: {
      hireDate: "2022-03-01", retireDate: "2025-03-01", weeklyHours: 40,
      pay3M: 9300000, annualBonus: 6000000, annualLeavePay: 600000
    },
    expect: {
      eligible: true, serviceDays: 1097, periodDays: 90,
      bonusShare: 1500000, leaveShare: 150000, wageTotal: 10950000,
      dailyAverage: 121666.67, severance: 10970000
    }
  },
  {
    name: "4) 평균임금 < 통상임금 — 통상임금 대체",
    input: {
      hireDate: "2023-01-01", retireDate: "2025-06-30", weeklyHours: 40,
      pay3M: 2400000, ordinaryHourly: 12000, dailyHours: 8
    },
    expect: {
      eligible: true, serviceDays: 912, periodDays: 92,
      dailyAverage: 26086.96, dailyOrdinary: 96000, usedOrdinary: true,
      appliedDaily: 96000, severance: 7196055
    }
  },
  {
    name: "5) 2월 포함 3개월 — 산정 92일",
    input: { hireDate: "2024-09-01", retireDate: "2026-02-28", weeklyHours: 40, pay3M: 7800000 },
    expect: {
      eligible: true, serviceDays: 546, periodDays: 92,
      periodStart: "2025-11-28", periodEnd: "2026-02-27",
      dailyAverage: 84782.61, severance: 3804765
    }
  },
  {
    name: "6) 월급·일급 혼합 급여 합산",
    input: {
      hireDate: "2023-04-01", retireDate: "2025-07-15", weeklyHours: 40,
      pay3M: 3000000 + 2850000 + 1545000
    },
    expect: { eligible: true, serviceDays: 837, periodDays: 91, dailyAverage: 81263.74, severance: 5590500 }
  },
  {
    name: "7) 주 15시간 미만 — 초단시간 제외",
    input: { hireDate: "2016-01-01", retireDate: "2025-12-31", weeklyHours: 12, pay3M: 600000 },
    expect: { eligible: false, hoursEnough: false, serviceDays: 3653, severance: 0 }
  },
  {
    name: "8) 윤년 낀 366일 재직",
    input: { hireDate: "2023-12-01", retireDate: "2024-11-30", weeklyHours: 40, pay3M: 9000000 },
    expect: { eligible: true, serviceDays: 366, periodDays: 92, dailyAverage: 97826.09, severance: 2942823 }
  }
];

const won = (n) => n.toLocaleString("ko-KR");
const near = (a, b) => Math.abs(a - b) <= 0.02;

let fail = 0;
for (const c of cases) {
  const r = calculateSeverance(c.input);
  const problems = [];

  if (!r.ok) problems.push(`계산 실패: ${r.error}`);

  for (const [key, want] of Object.entries(c.expect)) {
    const got = r[key];
    if (typeof want === "number" && !Number.isInteger(want)) {
      if (!near(got, want)) problems.push(`${key}: ${got} ≠ ${want}`);
    } else if (got !== want) {
      problems.push(`${key}: ${got} ≠ ${want}`);
    }
  }

  const ok = problems.length === 0;
  if (!ok) fail++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${c.name}\n` +
      `      재직 ${r.serviceDays}일 · 산정 ${r.periodStart}~${r.periodEnd}(${r.periodDays}일) · ` +
      `1일 평균 ${near(r.dailyAverage, Math.round(r.dailyAverage)) ? won(Math.round(r.dailyAverage)) : r.dailyAverage.toFixed(2)}원` +
      (r.usedOrdinary ? ` → 통상임금 ${won(r.dailyOrdinary)}원 대체` : "") +
      ` · 퇴직금 ${won(r.severance)}원` +
      (ok ? "" : `\n      ✗ ${problems.join(" / ")}`)
  );
}

console.log(fail === 0 ? `\n전체 ${cases.length}건 일치` : `\n불일치 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
