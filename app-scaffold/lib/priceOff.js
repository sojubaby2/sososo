// lib/priceOff.js
//
// [2026-12-07 신설] 시세를 끈 동안(lib/priceMode.js의 SHOW_PRICES = false) 가격을 다루는 주소(/api/...)가
// 바깥(야후·네이버·한국거래소)에 아무것도 묻지 않고 바로 "쉬는 중"이라고만 답하게 하는 한 줄짜리 응답.
//
// 재성님: "나머지도 정리하고" — 화면에서만 숨기는 것이 아니라, 뒤에서 도는 자동 작업(예약 실행)이
//   가격 자료를 계속 받아 오는 일도 멈추기 위한 장치입니다.
//   예약 실행(cron)이 이 주소들을 불러도 오류가 아니라 정상 응답(200)으로 끝나서, 실패 알림 메일이 오지 않습니다.
//
// 쓰는 법(각 route.js 맨 앞):  if (!SHOW_PRICES) return priceOff();

export function priceOff() {
  return Response.json(
    { off: true, message: "시세 기능은 지금 쉬는 중입니다(lib/priceMode.js)." },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
