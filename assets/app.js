/* 주휴수당 계산기 — 계산 로직 및 화면 처리 */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var form = $("calcForm");
  var wageEl = $("wage");
  var hoursEl = $("hours");
  var monthlyEl = $("monthly");
  var errorEl = $("error");
  var resultEl = $("result");

  var payMain = $("payMain");
  var headline = $("headline");
  var rowWage = $("rowWage");
  var rowHours = $("rowHours");
  var rowHol = $("rowHol");
  var rowPay = $("rowPay");
  var monthlyBox = $("monthlyBox");
  var mHours = $("mHours");
  var mPay = $("mPay");
  var mNote = $("mNote");
  var resultNote = $("resultNote");

  var WEEKS_PER_MONTH = 365 / 7 / 12; // ≈ 4.345238
  var MAX_WEEK_HOURS = 40;            // 주 40시간 상한
  var HOLIDAY_PER_FULL_WEEK = 8;      // 통상근로자 1일 8시간
  var MIN_HOURS = 15;                 // 근로기준법 제18조 제3항

  function digitsOnly(value) {
    return String(value).replace(/[^\d]/g, "");
  }

  function toNumber(value) {
    var raw = String(value).replace(/,/g, "").trim();
    if (raw === "") return NaN;
    return Number(raw);
  }

  function won(n) {
    return n.toLocaleString("ko-KR");
  }

  function hoursText(n) {
    var r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }

  function attendedYes() {
    var checked = document.querySelector('input[name="attended"]:checked');
    return !!checked && checked.value === "yes";
  }

  function syncRadioStyles() {
    var labels = document.querySelectorAll(".radio-opt");
    for (var i = 0; i < labels.length; i++) {
      var input = labels[i].querySelector("input");
      labels[i].classList.toggle("checked", !!(input && input.checked));
    }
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
    wageEl.removeAttribute("aria-invalid");
    hoursEl.removeAttribute("aria-invalid");
  }

  function calculate(wage, hours, attended) {
    var capped = Math.min(hours, MAX_WEEK_HOURS);
    var eligible = hours >= MIN_HOURS && attended;
    var holidayHours = eligible ? (capped / MAX_WEEK_HOURS) * HOLIDAY_PER_FULL_WEEK : 0;
    var weeklyPay = Math.round(holidayHours * wage);
    var monthlyHours = (capped + holidayHours) * WEEKS_PER_MONTH;
    var monthlyPay = Math.round(monthlyHours * wage);

    return {
      capped: capped,
      eligible: eligible,
      holidayHours: holidayHours,
      weeklyPay: weeklyPay,
      monthlyHours: monthlyHours,
      monthlyPay: monthlyPay,
      overForty: hours > MAX_WEEK_HOURS,
      underFifteen: hours < MIN_HOURS
    };
  }

  function render(r, wage, hours, attended) {
    payMain.innerHTML = won(r.weeklyPay) + '<span class="won">원</span>';
    payMain.classList.toggle("zero", r.weeklyPay === 0);

    if (r.eligible) {
      headline.innerHTML =
        '주휴시간 <span class="num">' + hoursText(r.holidayHours) + "시간</span> × 시급 " +
        won(wage) + "원";
    } else if (r.underFifteen) {
      headline.textContent = "4주 평균 1주 소정근로시간이 15시간 미만이라 주휴수당이 발생하지 않습니다";
    } else {
      headline.textContent = "개근하지 않은 주라 주휴수당이 발생하지 않습니다";
    }

    rowWage.textContent = won(wage) + "원";
    rowHours.textContent = hoursText(hours) + "시간" + (r.overForty ? " (주휴 계산은 40시간 기준)" : "");
    rowHol.textContent = hoursText(r.holidayHours) + "시간";
    rowPay.textContent = won(r.weeklyPay) + "원";

    if (monthlyEl.checked) {
      mHours.textContent = hoursText(r.monthlyHours) + "시간";
      mPay.textContent = won(r.monthlyPay) + "원";
      mNote.textContent = r.holidayHours === 0
        ? "주휴수당이 0원이라 월 환산에 주휴분이 포함되지 않았습니다. 연장근로수당은 별도입니다."
        : "매주 개근을 가정한 참고치이며, 연장근로수당은 별도입니다.";
      monthlyBox.classList.add("show");
    } else {
      monthlyBox.classList.remove("show");
    }

    resultNote.classList.remove("alert");
    if (r.underFifteen) {
      resultNote.classList.add("alert");
      resultNote.textContent =
        "4주 평균 1주 소정근로시간이 15시간 미만이면 근로기준법 제18조 제3항에 따라 주휴수당이 적용되지 않습니다.";
    } else if (!attended) {
      resultNote.classList.add("alert");
      resultNote.textContent =
        "그 주에 개근하지 않았다면 그 주의 주휴수당은 발생하지 않습니다. 지각·조퇴를 결근으로 처리하는지는 사업장 규정에 따릅니다.";
    } else if (r.overForty) {
      resultNote.textContent =
        "주 40시간을 넘는 " + hoursText(hours - MAX_WEEK_HOURS) +
        "시간은 연장근로라서 주휴시간 계산에서 제외했습니다. 연장근로수당은 별도로 정산됩니다.";
    } else {
      resultNote.textContent =
        "1주 소정근로일을 모두 출근했을 때 지급되는 금액입니다. 그 주에 결근이 생기면 주휴수당은 달라집니다.";
    }

    resultEl.classList.add("show");
  }

  function run(wageRaw, hoursRaw) {
    var wage = toNumber(wageRaw);
    var hours = toNumber(hoursRaw);
    var attended = attendedYes();

    if (!isFinite(wage) || wage <= 0) {
      showError("시급을 1원 이상 숫자로 입력해 주세요. (예: 10320)", wageEl);
      return;
    }
    if (!isFinite(hours) || hours < 0) {
      showError("4주 평균 1주 소정근로시간을 숫자로 입력해 주세요. (예: 20)", hoursEl);
      return;
    }

    clearError();
    render(calculate(wage, hours, attended), wage, hours, attended);
  }

  function liveUpdate() {
    var hasWage = wageEl.value.trim() !== "";
    var hasHours = hoursEl.value.trim() !== "";
    if (hasWage && hasHours) {
      run(wageEl.value, hoursEl.value);
    } else {
      clearError();
      resultEl.classList.remove("show");
    }
  }

  /* 시급: 숫자만 남기고 천 단위 콤마 표시 */
  wageEl.addEventListener("input", function () {
    var caretEnd = this.selectionStart === this.value.length;
    var digits = digitsOnly(this.value).replace(/^0+(?=\d)/, "");
    this.value = digits === "" ? "" : Number(digits).toLocaleString("ko-KR");
    if (caretEnd) {
      try { this.setSelectionRange(this.value.length, this.value.length); } catch (e) {}
    }
    liveUpdate();
  });

  /* 근로시간: 숫자와 소수점 하나만 허용 */
  hoursEl.addEventListener("input", function () {
    var cleaned = this.value.replace(/[^\d.]/g, "");
    var parts = cleaned.split(".");
    if (parts.length > 2) cleaned = parts[0] + "." + parts.slice(1).join("");
    this.value = cleaned;
    liveUpdate();
  });

  var radios = document.querySelectorAll('input[name="attended"]');
  for (var i = 0; i < radios.length; i++) {
    radios[i].addEventListener("change", function () {
      syncRadioStyles();
      liveUpdate();
    });
  }

  monthlyEl.addEventListener("change", liveUpdate);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    try {
      run(wageEl.value, hoursEl.value);
    } catch (err) {
      showError("계산 중 오류가 발생했습니다. 새로고침 후 다시 시도해 주세요.", null);
    }
  });

  $("resetBtn").addEventListener("click", function () {
    form.reset();
    wageEl.value = "";
    hoursEl.value = "";
    syncRadioStyles();
    clearError();
    resultEl.classList.remove("show");
    wageEl.focus();
  });

  syncRadioStyles();
})();
