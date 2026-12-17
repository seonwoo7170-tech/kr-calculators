/* 퇴직금 페이지 화면 로직(assets/severance-app.js) 동작 검증
 * - 실제 배포 코드(엔진+화면 스크립트)를 그대로 불러 최소 DOM 스텁 위에서 실행한다.
 * - 날짜 입력은 브라우저 자동화로 타이핑이 안 되므로, 화면 렌더링 경로를 이렇게 확인한다.
 *
 *   node tests/severance-page-run.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

function makeClassList() {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    toggle: (c, on) => { if (on) set.add(c); else set.delete(c); },
    contains: (c) => set.has(c)
  };
}

function makeEl(id) {
  const listeners = {};
  const attrs = {};
  return {
    id,
    value: "",
    textContent: "",
    innerHTML: "",
    selectionStart: 0,
    classList: makeClassList(),
    attrs,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    dispatch: (type, ev) => (listeners[type] || []).forEach((fn) => fn(ev || { preventDefault() {} })),
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
    focus: () => {},
    reset: () => {}
  };
}

const els = {};
const doc = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id))
};
els.form = null;

const sandbox = {
  window: {},
  document: doc,
  console
};
sandbox.window.document = doc;

const engineSrc = fs.readFileSync(path.join(root, "assets/severance-engine.js"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "assets/severance-app.js"), "utf8");

vm.createContext(sandbox);
vm.runInContext(engineSrc, sandbox, { filename: "severance-engine.js" });
// 브라우저에서는 window === globalThis 이므로 스텁에서도 같게 맞춘다.
sandbox.window.SeveranceEngine = sandbox.SeveranceEngine;
vm.runInContext(appSrc, sandbox, { filename: "severance-app.js" });

const $ = (id) => doc.getElementById(id);
const set = (id, v) => { $(id).value = v; };

const cases = [
  {
    name: "3년+ 상여·연차수당 (입사 2022-03-01, 퇴사 2025-03-01)",
    input: { hireDate: "2022-03-01", retireDate: "2025-03-01", weeklyHours: "40",
             pay3M: "9,300,000", annualBonus: "6,000,000", annualLeavePay: "600,000" },
    expect: { payMain: "10,970,000", rowService: "1,097일", rowPeriod: "2024.12.01 ~ 2025.02.28 (90일)",
              rowTotal: "10,950,000원", rowOrd: "미입력" }
  },
  {
    name: "통상임금 대체 (입사 2023-01-01, 퇴사 2025-06-30)",
    input: { hireDate: "2023-01-01", retireDate: "2025-06-30", weeklyHours: "40",
             pay3M: "2,400,000", ordinaryHourly: "12,000", dailyHours: "8" },
    expect: { payMain: "7,196,055", rowApplied: "96,000원 · 통상임금 적용" }
  },
  {
    name: "1년 미만 (입사 2025-06-01, 퇴사 2026-03-31)",
    input: { hireDate: "2025-06-01", retireDate: "2026-03-31", weeklyHours: "40", pay3M: "9,000,000" },
    expect: { payMain: "0", rowService: "304일" }
  },
  {
    name: "주 15시간 미만 (초단시간)",
    input: { hireDate: "2016-01-01", retireDate: "2025-12-31", weeklyHours: "12", pay3M: "600,000" },
    expect: { payMain: "0" }
  }
];

let fail = 0;
for (const c of cases) {
  // 초기화 후 입력
  set("hireDate", ""); set("retireDate", ""); set("weeklyHours", ""); set("pay3M", "");
  set("annualBonus", ""); set("annualLeavePay", ""); set("ordinaryHourly", ""); set("dailyHours", "8");
  for (const [k, v] of Object.entries(c.input)) set(k, v);

  $("calcForm").dispatch("submit");

  const got = {
    payMain: $("payMain").innerHTML.replace(/<span class="won">원<\/span>/, ""),
    rowService: $("rowService").innerHTML.replace(/<[^>]+>/g, "").split("·")[0].trim(),
    rowPeriod: $("rowPeriod").textContent,
    rowTotal: $("rowTotal").textContent,
    rowOrd: $("rowOrd").textContent,
    rowApplied: $("rowApplied").textContent,
    error: $("error").textContent,
    shown: $("result").classList.contains("show"),
    note: $("resultNote").textContent
  };

  const problems = [];
  if (!got.shown) problems.push("결과 패널이 열리지 않음");
  if (got.error) problems.push("오류: " + got.error);
  for (const [k, want] of Object.entries(c.expect)) {
    if (got[k] !== want) problems.push(`${k}: "${got[k]}" ≠ "${want}"`);
  }
  if (c.expect.payMain === "0" && !/퇴직금이 발생하지 않습니다|적용 대상이 아닙니다/.test(got.note)) {
    problems.push("자격 미달 안내 문구 없음: " + got.note.slice(0, 40));
  }

  const ok = problems.length === 0;
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name} → ${got.payMain}원 / ${got.rowService} / ${got.rowPeriod}`);
  if (!ok) console.log("      ✗ " + problems.join(" · "));
}

console.log(fail === 0 ? `\n화면 로직 ${cases.length}건 일치` : `\n화면 로직 불일치 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
