const { calculateWeeklyHolidayPay } = require("./engine.js");

const round1 = (n) => Math.round(n * 10) / 10;

const cases = [
  { name: "1) 10,000원 · 15시간 · 개근", wage: 10000, hours: 15, attended: true, hol: 3, pay: 30000, mh: null },
  { name: "2) 10,000원 · 20시간 · 개근", wage: 10000, hours: 20, attended: true, hol: 4, pay: 40000, mh: null },
  { name: "3) 10,000원 · 40시간 · 개근", wage: 10000, hours: 40, attended: true, hol: 8, pay: 80000, mh: 208.6 },
  { name: "4) 10,000원 · 14시간 · 개근", wage: 10000, hours: 14, attended: true, hol: 0, pay: 0, mh: null },
  { name: "5) 10,000원 · 40시간 · 결근", wage: 10000, hours: 40, attended: false, hol: 0, pay: 0, mh: null },
  { name: "6) 10,000원 · 17.5시간 · 개근", wage: 10000, hours: 17.5, attended: true, hol: 3.5, pay: 35000, mh: null },
  { name: "7) 10,000원 · 45시간 · 개근", wage: 10000, hours: 45, attended: true, hol: 8, pay: 80000, mh: 208.6 },
];

let fail = 0;
for (const c of cases) {
  const r = calculateWeeklyHolidayPay(c.wage, c.hours, c.attended);
  const okHol = round1(r.holidayHours) === c.hol;
  const okPay = r.weeklyPay === c.pay;
  const okMh = c.mh === null || round1(r.monthlyHours) === c.mh;
  const ok = okHol && okPay && okMh;
  if (!ok) fail++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${c.name}  → 주휴 ${round1(r.holidayHours)}시간 / ${r.weeklyPay.toLocaleString("ko-KR")}원` +
      (c.mh === null ? "" : ` / 월 ${round1(r.monthlyHours)}시간 (${r.monthlyPay.toLocaleString("ko-KR")}원)`)
  );
}
console.log(fail === 0 ? "\n전체 7건 일치" : `\n불일치 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
