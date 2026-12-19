/* 퇴직금 계산기 — 화면 처리 (계산은 assets/severance-engine.js) */
(function () {
  "use strict";

  var E = window.SeveranceEngine;
  var $ = function (id) { return document.getElementById(id); };

  var form = $("calcForm");
  var hireEl = $("hireDate");
  var retireEl = $("retireDate");
  var weeklyEl = $("weeklyHours");
  var pay3MEl = $("pay3M");
  var bonusEl = $("annualBonus");
  var leaveEl = $("annualLeavePay");
  var ordEl = $("ordinaryHourly");
  var dailyHoursEl = $("dailyHours");
  var errorEl = $("error");
  var resultEl = $("result");

  var payMain = $("payMain");
  var headline = $("headline");
  var rowService = $("rowService");
  var rowPeriod = $("rowPeriod");
  var rowPay3M = $("rowPay3M");
  var rowBonus = $("rowBonus");
  var rowLeave = $("rowLeave");
  var rowTotal = $("rowTotal");
  var rowAvg = $("rowAvg");
  var rowOrd = $("rowOrd");
  var rowApplied = $("rowApplied");
  var resultNote = $("resultNote");

  var FIELD = {
    hireDate: hireEl, retireDate: retireEl, weeklyHours: weeklyEl, pay3M: pay3MEl
  };
  var moneyEls = [pay3MEl, bonusEl, leaveEl, ordEl];
  var allEls = [hireEl, retireEl, weeklyEl, pay3MEl, bonusEl, leaveEl, ordEl, dailyHoursEl];

  function won(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function count(n) { return Number(n).toLocaleString("ko-KR"); }
  function dotDate(iso) { return String(iso).replace(/-/g, "."); }
  function num(value) {
    var raw = String(value == null ? "" : value).replace(/,/g, "").trim();
    return raw === "" ? NaN : Number(raw);
  }

  function showError(message, target) {
    errorEl.textContent = message;
    errorEl.classList.add("show");
    if (target) target.setAttribute("aria-invalid", "true");
    resultEl.classList.remove("show");
  }

  function clearError() {
    errorEl.textContent = "";
    errorEl.classList.remove("show");
    for (var i = 0; i < allEls.length; i++) allEls[i].removeAttribute("aria-invalid");
  }

  function render(r) {
    payMain.innerHTML = won(r.severance) + '<span class="won">원</span>';
    payMain.classList.toggle("zero", r.severance === 0);

    headline.innerHTML =
      "적용 1일임금 <span class=\"num\">" + won(r.appliedDaily) + "원</span> × 30일 × 재직 " +
      count(r.serviceDays) + "일 ÷ 365";

    rowService.innerHTML = count(r.serviceDays) + "일 <span class=\"dim\">· 약 " + (r.serviceDays / 365).toFixed(2) + "년</span>";
    rowPeriod.textContent = dotDate(r.periodStart) + " ~ " + dotDate(r.periodEnd) + " (" + r.periodDays + "일)";
    rowPay3M.textContent = won(r.pay3M) + "원";
    rowBonus.textContent = r.annualBonus > 0
      ? won(r.bonusShare) + "원 (" + won(r.annualBonus) + "원의 3/12)"
      : "—";
    rowLeave.textContent = r.annualLeavePay > 0
      ? won(r.leaveShare) + "원 (" + won(r.annualLeavePay) + "원의 3/12)"
      : "—";
    rowTotal.textContent = won(r.wageTotal) + "원";
    rowAvg.textContent = won(r.dailyAverage) + "원";
    rowOrd.textContent = r.ordinaryProvided ? won(r.dailyOrdinary) + "원" : "미입력";
    rowApplied.textContent = won(r.appliedDaily) + "원" + (r.usedOrdinary ? " · 통상임금 적용" : "");

    resultNote.classList.remove("alert");

    if (!r.longEnough) {
      resultNote.classList.add("alert");
      resultNote.textContent =
        "재직일수가 " + count(r.serviceDays) + "일로 계속근로기간 1년(365일)에 못 미쳐 퇴직금이 발생하지 않습니다. " +
        "근로자퇴직급여 보장법 제4조 제1항은 계속근로기간이 1년 미만인 근로자를 퇴직급여제도 적용에서 제외합니다. " +
        "취업규칙·근로계약에서 따로 정했다면 그 약정을 확인하세요.";
    } else if (!r.hoursEnough) {
      resultNote.classList.add("alert");
      resultNote.textContent =
        "4주 평균 1주 소정근로시간이 15시간 미만(초단시간근로자)이라 퇴직급여제도 적용 대상이 아닙니다. " +
        "어떤 주는 15시간을 넘고 어떤 주는 못 미쳐도 4주 평균으로 판단합니다.";
    } else if (r.usedOrdinary) {
      resultNote.classList.add("alert");
      resultNote.textContent =
        "1일 평균임금 " + won(r.dailyAverage) + "원이 1일 통상임금 " + won(r.dailyOrdinary) + "원보다 적어 " +
        "통상임금을 평균임금으로 적용했습니다(근로기준법 제2조 제2항).";
    } else if (r.ordinaryProvided) {
      resultNote.textContent =
        "1일 평균임금 " + won(r.dailyAverage) + "원이 1일 통상임금 " + won(r.dailyOrdinary) + "원보다 커서 평균임금을 적용했습니다. " +
        "세전 금액이며 1일 임금은 원 단위로 반올림해 표시합니다(퇴직금은 반올림 전 값으로 계산).";
    } else {
      resultNote.textContent =
        "통상임금을 입력하지 않아 통상임금 대체 적용(근로기준법 제2조 제2항)은 반영되지 않았습니다. " +
        "세전 금액이며 1일 임금은 원 단위로 반올림해 표시합니다(퇴직금은 반올림 전 값으로 계산).";
    }

    resultEl.classList.add("show");
  }

  function run() {
    var r = E.calculateSeverance({
      hireDate: hireEl.value,
      retireDate: retireEl.value,
      weeklyHours: weeklyEl.value,
      pay3M: pay3MEl.value,
      annualBonus: bonusEl.value,
      annualLeavePay: leaveEl.value,
      ordinaryHourly: ordEl.value,
      dailyHours: dailyHoursEl.value
    });

    if (!r.ok) {
      showError(r.error, FIELD[r.field] || null);
      return;
    }

    clearError();
    render(r);
  }

  function requiredFilled() {
    return hireEl.value !== "" && retireEl.value !== "" &&
      weeklyEl.value.trim() !== "" && pay3MEl.value.trim() !== "";
  }

  function liveUpdate() {
    if (requiredFilled()) {
      run();
    } else {
      clearError();
      resultEl.classList.remove("show");
    }
  }

  /* 원 단위 입력: 숫자만 남기고 천 단위 콤마 */
  function attachMoneyFormat(el) {
    el.addEventListener("input", function () {
      var caretEnd = this.selectionStart === this.value.length;
      var digits = this.value.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
      this.value = digits === "" ? "" : Number(digits).toLocaleString("ko-KR");
      if (caretEnd) {
        try { this.setSelectionRange(this.value.length, this.value.length); } catch (e) {}
      }
      liveUpdate();
    });
  }

  for (var m = 0; m < moneyEls.length; m++) attachMoneyFormat(moneyEls[m]);

  /* 시간 입력: 숫자와 소수점 하나만 */
  function attachHoursFormat(el) {
    el.addEventListener("input", function () {
      var cleaned = this.value.replace(/[^\d.]/g, "");
      var parts = cleaned.split(".");
      if (parts.length > 2) cleaned = parts[0] + "." + parts.slice(1).join("");
      this.value = cleaned;
      liveUpdate();
    });
  }

  attachHoursFormat(weeklyEl);
  attachHoursFormat(dailyHoursEl);

  [hireEl, retireEl].forEach(function (el) {
    el.addEventListener("change", liveUpdate);
    el.addEventListener("input", liveUpdate);
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    try {
      if (!requiredFilled()) {
        var missing = !hireEl.value ? hireEl
          : !retireEl.value ? retireEl
          : weeklyEl.value.trim() === "" ? weeklyEl
          : pay3MEl;
        showError("입사일·퇴사일·주 소정근로시간·3개월 급여 총액을 모두 입력해 주세요.", missing);
        return;
      }
      run();
    } catch (err) {
      showError("계산 중 오류가 발생했습니다. 새로고침 후 다시 시도해 주세요.", null);
    }
  });

  $("resetBtn").addEventListener("click", function () {
    form.reset();
    hireEl.value = "";
    retireEl.value = "";
    weeklyEl.value = "";
    pay3MEl.value = "";
    bonusEl.value = "";
    leaveEl.value = "";
    ordEl.value = "";
    dailyHoursEl.value = "8";
    clearError();
    resultEl.classList.remove("show");
    hireEl.focus();
  });

  /* 기본값: 1일 소정근로시간 8시간 */
  if (!dailyHoursEl.value) dailyHoursEl.value = "8";
})();
