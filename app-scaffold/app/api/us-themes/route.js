// app/api/us-themes/route.js
//
// [2026-11-18 신설] 미국 주식 테마와 밤사이 등락률 — 설명은 lib/usThemeQuotes.js
//   시세를 못 받아도 테마·종목 표는 그대로 내줍니다(등락률만 빈칸).
import { SHOW_PRICES } from "../../../lib/priceMode";
import { getUsThemes, getUsThemesBare } from "../../../lib/usThemeQuotes";

export const dynamic = "force-dynamic";

export async function GET() {
  // [2026-12-30] 시세를 끈 동안에도 "테마 — 종목" 정리는 내줍니다(파일에 있는 목록이라 바깥에 묻지 않고, 주가·등락률은 비움).
  //   12/7에 시세를 끄면서 시세와 상관없는 이 목록까지 같이 꺼져 있었습니다. 재성님: "우리 저번에 관련주에 미국꺼도 정리하지 않았었나?"
  if (!SHOW_PRICES) {
    return Response.json({ ...getUsThemesBare(), bare: false, noPrice: true }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
  }
  let data;
  try {
    data = await getUsThemes();
  } catch {
    data = getUsThemesBare();
  }
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" } });
}
