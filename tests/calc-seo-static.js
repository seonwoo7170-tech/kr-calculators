/* calc 사이트 정적 검사 — 2026-12-20 실업급여 계산기 배포·SEO 반영분
 * - 실업급여 페이지: title/canonical/GA4/폼 가드/FAQ JSON-LD=화면 일치/일정 섹션/금지 API
 * - calc 홈: title·meta description·카드 자격 문구·FAQ 3개+FAQPage JSON-LD 일치·기준일·상호 링크
 * - 퇴직금·주휴 페이지 ↔ 실업급여 상호 링크, sitemap 4개 URL
 *
 *   node tests/calc-seo-static.js
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const home = read("index.html");
const unemp = read("unemployment-benefit/index.html");
const sev = read("severance-pay/index.html");
const week = read("weekly-holiday-pay/index.html");
const sitemap = read("sitemap.xml");

let fail = 0;
function check(name, cond, detail) {
  if (cond) console.log(`PASS  ${name}${detail ? " → " + detail : ""}`);
  else { fail++; console.log(`FAIL  ${name}${detail ? " → " + detail : ""}`); }
}
const norm = (s) => s.replace(/\s+/g, " ").trim();
const getTitle = (html) => (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
const getMeta = (html, name) => {
  const m = html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`));
  return m ? m[1] : "";
};
const getLd = (html) => {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};
const getFaqLd = (ld) => {
  if (!ld) return null;
  if (ld["@type"] === "FAQPage") return ld;
  const g = ld["@graph"] || [];
  return g.find((x) => x["@type"] === "FAQPage") || null;
};
const getVisibleFaq = (html) => {
  const out = [];
  const re = /<details>\s*<summary>([\s\S]*?)<\/summary>\s*<div class="answer">\s*<p>([\s\S]*?)<\/p>\s*<\/div>\s*<\/details>/g;
  let m;
  while ((m = re.exec(html))) out.push({ q: norm(m[1]), a: norm(m[2]) });
  return out;
};
const faqMatches = (ldPage, visible) => {
  const ent = (ldPage && ldPage.mainEntity) || [];
  if (ent.length !== visible.length) return { ok: false, why: `개수 ${ent.length}≠${visible.length}` };
  for (let i = 0; i < ent.length; i++) {
    if (norm(ent[i].name) !== visible[i].q) return { ok: false, why: `Q${i + 1} 불일치: ${ent[i].name} / ${visible[i].q}` };
    if (norm(ent[i].acceptedAnswer.text) !== visible[i].a) return { ok: false, why: `A${i + 1} 불일치` };
  }
  return { ok: true };
};

/* ── 공통 ── */
for (const [name, html] of [["홈", home], ["실업급여", unemp], ["퇴직금", sev], ["주휴", week]]) {
  check(`${name}: U+FFFD 없음`, !html.includes("\uFFFD"));
  check(`${name}: GA4 G-JLPSK6SD6K 1회 config`, (html.match(/G-JLPSK6SD6K/g) || []).length === 2 && /gtag\('config', 'G-JLPSK6SD6K'\)/.test(html));
  check(`${name}: 애드센스 로더`, html.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8503212673862338"));
  check(`${name}: h1 1개`, (html.match(/<h1[\s>]/g) || []).length === 1);
}

/* ── calc 홈 ── */
const HOME_TITLE = "퇴직금·주휴수당·실업급여 계산기 2026 | 무료, 입력값은 브라우저에서만 처리";
const HOME_DESC = "입사일·퇴사일·최근 3개월 급여로 예상 퇴직금을, 시급·주 근로시간으로 주휴수당을 계산합니다. 2026년 기준, 회원가입 없이 브라우저에서만 계산하며, 입력값은 우리 서버로 전송되지 않습니다(방문 통계 GA4 수집).";
check("홈: title 일치", getTitle(home) === HOME_TITLE, getTitle(home));
check("홈: meta description 일치", getMeta(home, "description") === HOME_DESC);
check("홈: meta description 50~160자", getMeta(home, "description").length >= 50 && getMeta(home, "description").length <= 160, `${getMeta(home, "description").length}자`);
check("홈: canonical", home.includes('<link rel="canonical" href="https://calc.5minutes-info.com/" />'));
check("홈: H1에 '2026년 기준' 포함", /<h1>[^<]*2026년 기준/.test(home));
check("홈: 절대 표현(전송 없음/업로드 없음) 없음", !/전송 없음|업로드 없음|전송되지 않음/.test(getTitle(home) + getMeta(home, "description")));
const cardLinks = [...home.matchAll(/<a class="tool" href="([^"]+)">/g)].map((m) => m[1]);
check("홈: 카드 3개(퇴직금·주휴·실업급여)", cardLinks.join(",") === "severance-pay/,weekly-holiday-pay/,unemployment-benefit/", cardLinks.join(","));
const eligs = [...home.matchAll(/<span class="t-elig">([^<]+)<\/span>/g)].map((m) => m[1]);
check("홈: 카드 자격 문구 3개 각각 '기본 요건' 수준", eligs.length === 3 && eligs.every((e) => e.startsWith("기본 요건:")) && eligs[0].includes("계속근로 1년") && eligs[1].includes("개근") && eligs[2].includes("180일") && new Set(eligs).size === 3);
check("홈: 자격 문구에 '대상' 단정 없음", !eligs.some((e) => /이면 대상|받을 수 있습니다/.test(e)));
const homeFaqVisible = getVisibleFaq(home);
const homeFaqLd = getFaqLd(getLd(home));
const hm = faqMatches(homeFaqLd, homeFaqVisible);
check("홈: FAQ 화면 3개 + FAQPage JSON-LD 글자까지 일치", homeFaqVisible.length === 3 && !!homeFaqLd && hm.ok, hm.ok ? `${homeFaqVisible.length}개` : hm.why);
check("홈: FAQ에 세전 기준 명시", homeFaqVisible.some((f) => f.a.includes("세전 기준")));
check("홈: 기준일·법령 출처 한 줄", /<p class="updated">기준일: 2026-12-20 · [^<]*법[^<]*기준<\/p>/.test(home));
check("홈: 하단 상호 링크 3종", home.includes('href="severance-pay/"') && home.includes('href="weekly-holiday-pay/"') && home.includes('href="unemployment-benefit/"'));
check("홈: WebSite hasPart 3개", (() => { const ld = getLd(home); const site = (ld["@graph"] || []).find((x) => x["@type"] === "WebSite"); return site && site.hasPart.length === 3; })());

/* ── 실업급여 페이지 ── */
const U_TITLE = "실업급여 계산기 2026 - 자진퇴사 시 수급 요건·예상 수령액";
check("실업급여: title 일치", getTitle(unemp) === U_TITLE, getTitle(unemp));
check("실업급여: meta description 50~160자", (() => { const d = getMeta(unemp, "description"); return d.length >= 50 && d.length <= 160; })(), `${getMeta(unemp, "description").length}자`);
check("실업급여: title·description에 절대 표현 없음", !/전송 없음|업로드 없음|전송되지 않음/.test(getTitle(unemp) + getMeta(unemp, "description")));
check("실업급여: canonical·og:url", unemp.includes('<link rel="canonical" href="https://calc.5minutes-info.com/unemployment-benefit/" />') && unemp.includes('<meta property="og:url" content="https://calc.5minutes-info.com/unemployment-benefit/" />'));
check("실업급여: 기준일 2026-12-20 표기", unemp.includes("기준일: 2026-12-20") && unemp.includes('<span class="pill">기준일 2026-12-20</span>'));
const uFaqVisible = getVisibleFaq(unemp);
const uFaqLd = getFaqLd(getLd(unemp));
const um = faqMatches(uFaqLd, uFaqVisible);
check("실업급여: FAQ 화면·FAQPage JSON-LD 글자까지 일치", uFaqVisible.length === 4 && !!uFaqLd && um.ok, um.ok ? `${uFaqVisible.length}개` : um.why);
check("실업급여: FAQ에 일정·수급 질문 포함", uFaqVisible.some((f) => f.q.includes("실업인정일")));
const formMatch = unemp.match(/<form[^>]*id="benefitForm"[\s\S]*?<\/form>/);
check("실업급여: benefitForm onsubmit 가드", !!formMatch && /onsubmit="return false;"/.test(formMatch[0].split(">")[0] + ">") || /onsubmit="return false;"/.test(formMatch[0].slice(0, 300)));
check("실업급여: benefitForm 내부 name 속성 0건", !!formMatch && !/\sname="/.test(formMatch[0]));
check("실업급여: 저장·전송 API 0건", !/localStorage|sessionStorage|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon/.test(unemp));
check("실업급여: 일정 입력(퇴사일·신청일) 존재", unemp.includes('id="retireDate"') && unemp.includes('id="applyDate"') && /<input type="date" id="retireDate"/.test(unemp));
check("실업급여: 일정 출력 요소·문구 존재", unemp.includes('id="scheduleTableWrap"') && unemp.includes("실업인정일") && unemp.includes("예상 입금일") && unemp.includes("재취업활동") && unemp.includes("대기기간"));
check("실업급여: 고용센터 지정 단서·예외 안내", unemp.includes("담당자가 지정") && unemp.includes("반복수급자") && unemp.includes("장기수급자") && unemp.includes("만 60세 이상") && unemp.includes("1~3영업일"));
check("실업급여: '우리 서버로 전송되지 않습니다(방문 통계 GA4 수집)' 통일 + '외부로 전송' 없음", unemp.includes("우리 서버로 전송되지 않습니다(방문 통계 GA4 수집)") && !unemp.includes("외부로 전송"));
check("실업급여: og:description에도 '우리 서버' 문구 포함", (() => { const m = unemp.match(/<meta property="og:description" content="([^"]*)"/); return !!m && m[1].includes("우리 서버로 전송되지 않습니다(방문 통계 GA4 수집)"); })());
check("실업급여: 12개월 만료 절단 필드·문구", unemp.includes("수급기간 만료일") && unemp.includes("실제 수급 가능 일수") && unemp.includes("만료로 미지급(소멸)되는 잔여 일수") && unemp.includes('id="schedExpiry"') && unemp.includes('id="schedPayable"') && unemp.includes('id="schedExpired"') && unemp.includes("이직일 기준 12개월") && unemp.includes("function addMonthsUtc") && unemp.includes("benefitPeriodMonths: 12"));
check("실업급여: 공휴일 미반영 안내 문구(일정 표 인접)", unemp.includes("공휴일은 자동 반영되지 않아, 실제 실업인정일·입금일은 고용센터 지정 및 은행 영업일 사정에 따라 더 밀릴 수 있습니다.") && unemp.includes('id="scheduleHolidayGuidance"'));
check("실업급여: 최신 1350 재취업활동 기준(2~3차·4~7차·8차~) + 일반 수급자·신청일+14일 가정", unemp.includes("2~3차 4주 1회 이상") && unemp.includes("4~7차 4주 2회 이상") && unemp.includes("8차 이후") && unemp.includes("1주 1회 이상 구직활동만 인정") && unemp.includes("일반 수급자 기준 · 신청일+14일 가정"));
check("실업급여: 1차 '통상 8일분(주말 조정 시 9~10일분 변동 가능)' 문구 + '영업일 기준 8일분' 제거", unemp.includes("통상 8일분") && unemp.includes("9~10일분 변동 가능") && !unemp.includes("영업일 기준 8일분"));
check("실업급여: 고용24 확인 안내 링크", unemp.includes("https://www.work24.go.kr") && unemp.includes("고용24"));
check("실업급여: 법령 출처에 §44·§49·예규 제249호", unemp.includes("제44조") && unemp.includes("제49조") && unemp.includes("예규 제249호") && unemp.includes("제12조"));
check("실업급여: 하단 상호 링크(퇴직금·주휴)", unemp.includes('href="../severance-pay/"') && unemp.includes('href="../weekly-holiday-pay/"'));
check("퇴직금→실업급여 링크", sev.includes('href="../unemployment-benefit/"'));
check("주휴→실업급여 링크", week.includes('href="../unemployment-benefit/"'));

/* ── sitemap ── */
check("sitemap: /unemployment-benefit/ 포함", sitemap.includes("<loc>https://calc.5minutes-info.com/unemployment-benefit/</loc>"));
check("sitemap: URL 4개", (sitemap.match(/<url>/g) || []).length === 4);
check("sitemap: lastmod 2026-12-20", (sitemap.match(/<lastmod>2026-12-20<\/lastmod>/g) || []).length === 4);

console.log(fail === 0 ? "\ncalc 정적 검사 전체 통과" : `\ncalc 정적 검사 실패 ${fail}건`);
process.exit(fail === 0 ? 0 : 1);
