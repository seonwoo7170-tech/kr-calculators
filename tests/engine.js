// 주휴수당 계산기 — 계산 엔진 (화면과 분리해 테스트)
const WEEKS_PER_MONTH = 365 / 7 / 12;
const MAX_WEEK_HOURS = 40;
const HOLIDAY_PER_FULL_WEEK = 8;
const MIN_HOURS = 15;

function calculateWeeklyHolidayPay(wage, hours, attended) {
  const capped = Math.min(hours, MAX_WEEK_HOURS);
  const eligible = hours >= MIN_HOURS && attended;
  const holidayHours = eligible ? (capped / MAX_WEEK_HOURS) * HOLIDAY_PER_FULL_WEEK : 0;
  return {
    capped,
    eligible,
    holidayHours,
    weeklyPay: Math.round(holidayHours * wage),
    monthlyHours: (capped + holidayHours) * WEEKS_PER_MONTH,
    monthlyPay: Math.round((capped + holidayHours) * WEEKS_PER_MONTH * wage)
  };
}

module.exports = { calculateWeeklyHolidayPay };
