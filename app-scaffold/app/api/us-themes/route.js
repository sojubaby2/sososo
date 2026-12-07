// app/api/us-themes/route.js
//
// [2026-11-18 신설] 미국 주식 테마와 밤사이 등락률 — 설명은 lib/usThemeQuotes.js
//   시세를 못 받아도 테마·종목 표는 그대로 내줍니다(등락률만 빈칸).
import { SHOW_PRICES } from "../../../lib/priceMode";
import { priceOff } from "../../../lib/priceOff";
import { getUsThemes, getUsThemesBare } from "../../../lib/usThemeQuotes";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!SHOW_PRICES) return priceOff(); // [2026-12-07] 시세 끄기 — 바깥에 묻지 않고 바로 끝냄(lib/priceOff.js)
  let data;
  try {
    data = await getUsThemes();
  } catch {
    data = getUsThemesBare();
  }
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" } });
}
