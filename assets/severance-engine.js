/* 퇴직금 계산기 — 계산 엔진 (화면과 분리, 브라우저·Node 공용)
 *
 * 근거
 *  - 근로자퇴직급여 보장법 제4조 제1항(1년 미만·주 15시간 미만 제외), 제8조 제1항(1년에 30일분 이상)
 *  - 근로기준법 제2조 제1항 제6호(평균임금 정의), 같은 조 제2항(통상임금이 더 크면 통상임금 적용)
 *  - 근로기준법 시행령 제2조 제1항(산정 제외기간), 제6조(통상임금)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SeveranceEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MS_DAY = 86400000;
  var MIN_SERVICE_DAYS = 365;   // 계속근로기간 1년
  var MIN_WEEKLY_HOURS = 15;    // 4주 평균 1주 소정근로시간
  var PAY_DAYS_PER_YEAR = 30;   // 근로자퇴직급여 보장법 제8조 제1항
  var YEAR_DAYS = 365;
  var DEFAULT_DAILY_HOURS = 8;

  function parseDate(value) {
    if (!value) return null;
    var m = String(value).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var ts = Date.UTC(y, mo - 1, d);
    var dt = new Date(ts);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return ts;
  }

  function toNumber(value) {
    if (value === null || value === undefined) return NaN;
    var raw = String(value).replace(/,/g, "").trim();
    if (raw === "") return NaN;
    return Number(raw);
  }

  function daysInMonth(year, month) { // month: 1~12
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function addMonthsClamped(ts, delta) {
    var d = new Date(ts);
    var total = d.getUTCFullYear() * 12 + d.getUTCMonth() + delta;
    var year = Math.floor(total / 12);
    var month = total % 12;           // 0~11
    if (month < 0) { month += 12; year -= 1; }
    var day = Math.min(d.getUTCDate(), daysInMonth(year, month + 1));
    return Date.UTC(year, month, day);
  }

  function calendarDiff(fromTs, toTs) {
    var f = new Date(fromTs), t = new Date(toTs);
    var y = t.getUTCFullYear() - f.getUTCFullYear();
    var m = t.getUTCMonth() - f.getUTCMonth();
    var d = t.getUTCDate() - f.getUTCDate();
    if (d < 0) {
      m -= 1;
      var prevMonth = t.getUTCMonth(); // 0~11, 이전 달은 (m-1)
      var pm = prevMonth === 0 ? 12 : prevMonth;
      var py = prevMonth === 0 ? t.getUTCFullYear() - 1 : t.getUTCFullYear();
      d += daysInMonth(py, pm);
    }
    if (m < 0) { y -= 1; m += 12; }
    return { years: y, months: m, days: d };
  }

  function formatDate(ts) {
    var d = new Date(ts);
    var mm = String(d.getUTCMonth() + 1);
    var dd = String(d.getUTCDate());
    if (mm.length < 2) mm = "0" + mm;
    if (dd.length < 2) dd = "0" + dd;
    return d.getUTCFullYear() + "-" + mm + "-" + dd;
  }

  /**
   * @param {Object} input
   *   hireDate, retireDate : "YYYY-MM-DD"
   *   weeklyHours          : 4주 평균 1주 소정근로시간
   *   pay3M                : 퇴직 전 3개월 급여 총액
   *   annualBonus          : 연간 상여금 총액 (선택)
   *   annualLeavePay       : 연간 연차미사용수당 총액 (선택)
   *   ordinaryHourly       : 통상시급 (선택)
   *   dailyHours           : 1일 소정근로시간 (선택, 기본 8)
   */
  function calculateSeverance(input) {
    input = input || {};
    var hire = parseDate(input.hireDate);
    var retire = parseDate(input.retireDate);

    if (!hire) return { ok: false, error: "입사일을 올바르게 입력해 주세요.", field: "hireDate" };
    if (!retire) return { ok: false, error: "퇴사일을 올바르게 입력해 주세요.", field: "retireDate" };
    if (retire <= hire) return { ok: false, error: "퇴사일이 입사일보다 뒤여야 합니다.", field: "retireDate" };

    var serviceDays = Math.round((retire - hire) / MS_DAY) + 1; // 초일 산입
    var periodStart = addMonthsClamped(retire, -3);
    var periodEnd = retire - MS_DAY;                            // 퇴직일(초일)은 총일수에서 제외
    var periodDays = Math.round((periodEnd - periodStart) / MS_DAY) + 1;

    var weeklyHours = toNumber(input.weeklyHours);
    if (!isFinite(weeklyHours) || weeklyHours < 0) {
      return { ok: false, error: "4주 평균 1주 소정근로시간을 숫자로 입력해 주세요. (예: 40)", field: "weeklyHours" };
    }

    var pay3M = toNumber(input.pay3M);
    if (!isFinite(pay3M) || pay3M <= 0) {
      return { ok: false, error: "퇴직 전 3개월 급여 총액을 1원 이상 숫자로 입력해 주세요.", field: "pay3M" };
    }
    var annualBonus = toNumber(input.annualBonus);
    if (!isFinite(annualBonus) || annualBonus < 0) annualBonus = 0;
    var annualLeavePay = toNumber(input.annualLeavePay);
    if (!isFinite(annualLeavePay) || annualLeavePay < 0) annualLeavePay = 0;

    var ordinaryHourly = toNumber(input.ordinaryHourly);
    if (!isFinite(ordinaryHourly) || ordinaryHourly < 0) ordinaryHourly = 0;
    var dailyHours = toNumber(input.dailyHours);
    if (!isFinite(dailyHours) || dailyHours <= 0) dailyHours = DEFAULT_DAILY_HOURS;

    var longEnough = serviceDays >= MIN_SERVICE_DAYS;
    var hoursEnough = weeklyHours >= MIN_WEEKLY_HOURS;
    var eligible = longEnough && hoursEnough;

    var bonusShare = annualBonus * 3 / 12;
    var leaveShare = annualLeavePay * 3 / 12;
    var wageTotal = pay3M + bonusShare + leaveShare;

    var dailyAverage = wageTotal / periodDays;
    var dailyOrdinary = ordinaryHourly > 0 ? ordinaryHourly * dailyHours : 0;
    var ordinaryProvided = ordinaryHourly > 0;
    var usedOrdinary = ordinaryProvided && dailyOrdinary > dailyAverage;
    var appliedDaily = usedOrdinary ? dailyOrdinary : dailyAverage;

    var severance = eligible ? Math.round(appliedDaily * PAY_DAYS_PER_YEAR * serviceDays / YEAR_DAYS) : 0;

    return {
      ok: true,
      eligible: eligible,
      longEnough: longEnough,
      hoursEnough: hoursEnough,
      serviceDays: serviceDays,
      serviceSpan: calendarDiff(hire, retire),
      periodStart: formatDate(periodStart),
      periodEnd: formatDate(periodEnd),
      periodDays: periodDays,
      pay3M: pay3M,
      annualBonus: annualBonus,
      annualLeavePay: annualLeavePay,
      bonusShare: bonusShare,
      leaveShare: leaveShare,
      wageTotal: wageTotal,
      dailyAverage: dailyAverage,
      dailyOrdinary: dailyOrdinary,
      ordinaryProvided: ordinaryProvided,
      usedOrdinary: usedOrdinary,
      appliedDaily: appliedDaily,
      severance: severance,
      serviceYears: serviceDays / YEAR_DAYS
    };
  }

  return {
    calculateSeverance: calculateSeverance,
    parseDate: parseDate,
    formatDate: formatDate,
    calendarDiff: calendarDiff,
    MIN_SERVICE_DAYS: MIN_SERVICE_DAYS,
    MIN_WEEKLY_HOURS: MIN_WEEKLY_HOURS
  };
});
