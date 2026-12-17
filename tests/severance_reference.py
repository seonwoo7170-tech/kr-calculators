"""퇴직금 계산 교차검증용 독립 참조 구현 (Python, Decimal 기반).

JS 엔진(assets/severance-engine.js)과 별개로 날짜·반올림을 다시 구현해
두 구현의 결과가 같은지 비교한다. 알고리즘:
  재직일수   = 퇴직일 - 입사일 + 1 (초일 산입)
  산정기간   = (퇴직일 - 3개월) ~ (퇴직일 - 1일), 실제 달력 일수
  1일 평균임금 = (3개월 급여 + 연간상여*3/12 + 연간연차수당*3/12) / 산정기간 일수
  1일 통상임금 = 통상시급 * 1일 소정근로시간
  적용임금   = max(평균임금, 통상임금)  (통상임금을 입력한 경우)
  퇴직금     = ROUND_HALF_UP(적용임금 * 30 * 재직일수 / 365)
"""
import json
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def add_months(d: date, months: int) -> date:
    total = d.year * 12 + (d.month - 1) + months
    year, month = divmod(total, 12)
    month += 1
    # 말일 보정
    day = d.day
    while True:
        try:
            return date(year, month, day)
        except ValueError:
            day -= 1


def days_between(a: date, b: date) -> int:
    return (b - a).days


def calc(hire, retire, weekly_hours, pay3m, bonus=0, leave=0, ordinary_hourly=0, daily_hours=8):
    service_days = days_between(hire, retire) + 1
    period_start = add_months(retire, -3)
    period_end = retire - timedelta(days=1)
    period_days = days_between(period_start, period_end) + 1

    eligible = service_days >= 365 and weekly_hours >= 15

    pay = Decimal(str(pay3m)) + Decimal(str(bonus)) * 3 / 12 + Decimal(str(leave)) * 3 / 12
    daily_avg = pay / Decimal(period_days)
    daily_ord = Decimal(str(ordinary_hourly)) * Decimal(str(daily_hours)) if ordinary_hourly else Decimal(0)
    used_ord = ordinary_hourly > 0 and daily_ord > daily_avg
    applied = daily_ord if used_ord else daily_avg

    if eligible:
        raw = applied * 30 * Decimal(service_days) / Decimal(365)
        severance = int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    else:
        severance = 0

    return {
        "eligible": eligible,
        "serviceDays": service_days,
        "periodStart": period_start.isoformat(),
        "periodEnd": period_end.isoformat(),
        "periodDays": period_days,
        "dailyAverage": float(daily_avg),
        "dailyOrdinary": float(daily_ord),
        "usedOrdinary": used_ord,
        "appliedDaily": float(applied),
        "severance": severance,
    }


CASES = [
    ("1) 1년 미만 — 퇴직금 없음", dict(
        hire=date(2025, 6, 1), retire=date(2026, 3, 31),
        weekly_hours=40, pay3m=9_000_000)),
    ("2) 딱 1년(365일) — 30일분", dict(
        hire=date(2025, 1, 1), retire=date(2025, 12, 31),
        weekly_hours=40, pay3m=9_000_000)),
    ("3) 3년+ — 상여금·연차수당 3/12 가산", dict(
        hire=date(2022, 3, 1), retire=date(2025, 3, 1),
        weekly_hours=40, pay3m=9_300_000, bonus=6_000_000, leave=600_000)),
    ("4) 평균임금 < 통상임금 — 통상임금 대체", dict(
        hire=date(2023, 1, 1), retire=date(2025, 6, 30),
        weekly_hours=40, pay3m=2_400_000, ordinary_hourly=12_000, daily_hours=8)),
    ("5) 2월 포함 3개월 — 92일 산정", dict(
        hire=date(2024, 9, 1), retire=date(2026, 2, 28),
        weekly_hours=40, pay3m=7_800_000)),
    ("6) 월급·일급 혼합 급여", dict(
        hire=date(2023, 4, 1), retire=date(2025, 7, 15),
        weekly_hours=40, pay3m=3_000_000 + 2_850_000 + 1_545_000)),
    ("7) 주 15시간 미만 — 초단시간 제외", dict(
        hire=date(2016, 1, 1), retire=date(2025, 12, 31),
        weekly_hours=12, pay3m=600_000)),
    ("8) 윤년 낀 366일 재직", dict(
        hire=date(2023, 12, 1), retire=date(2024, 11, 30),
        weekly_hours=40, pay3m=9_000_000)),
]

if __name__ == "__main__":
    out = []
    for name, kw in CASES:
        r = calc(**kw)
        r["name"] = name
        out.append(r)
        print(f"{name}\n  재직 {r['serviceDays']}일 · 산정 {r['periodStart']}~{r['periodEnd']} ({r['periodDays']}일)")
        print(f"  1일 평균임금 {r['dailyAverage']:,.2f}원 · 통상 {r['dailyOrdinary']:,.0f}원 · 대체 {r['usedOrdinary']} · 적용 {r['appliedDaily']:,.2f}원")
        print(f"  퇴직금 {r['severance']:,}원\n")
    with open("expected.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
