// lib/wwwRedirect.js
//
// [2027-01-01 신설] www.newsmeme.co.kr → newsmeme.co.kr 로 넘기기(custom-worker.js 가 맨 앞에서 부름)
//   같은 페이지가 두 주소로 구글에 따로 등록되는 것을 막는 일입니다.
//   12/31에는 next.config.mjs 의 redirects 로 했는데, Cloudflare 변환기가 /stock/419530 처럼 빗금이 두 번 이상 든
//   주소를 옮기다가 500 오류를 냈습니다(/themes 같은 짧은 주소만 정상). 그래서 여기서 주소만 바꿔 바로 돌려보냅니다.
//   /api 와 /_next 는 그대로 둡니다(자동 수집 프로그램이 부르는 주소라 건드리지 않음).
export function wwwRedirect(request) {
  const url = new URL(request.url);
  if (url.hostname !== "www.newsmeme.co.kr") return null;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/")) return null;
  url.hostname = "newsmeme.co.kr";
  url.protocol = "https:";
  return new Response(null, { status: 308, headers: { Location: url.href, "Cache-Control": "public, max-age=3600" } });
}
