import { SHOW_PRICES } from "../../../lib/priceMode";
import { priceOff } from "../../../lib/priceOff";
// GET /api/gold
//
// Proxies gold-api.com's live XAU (gold) price. This API is free, needs no
// key, and even has CORS enabled for direct browser use — but we still route
// it through our own server so the frontend has one consistent place to add
// the KRW conversion once the exchange-rate API is wired in.
//
// NOTE: the exact response field names from gold-api.com haven't been
// verified end-to-end yet (their docs page didn't show a sample payload for
// this endpoint). This route passes the raw JSON straight through — check
// the actual response shape at https://gold-api.com/docs once deployed and
// adjust the frontend's field access (currently assumes something like
// `price`) if needed.
//
// force-dynamic: no `request` param + a cacheable fetch means Next.js would
// otherwise try to call gold-api.com once at BUILD time to prerender this
// route — if that build-time call fails (network hiccup in the CI
// container), it fails the whole Cloudflare deploy. This makes it run only
// per actual request instead, like the rest of this app's API routes.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!SHOW_PRICES) return priceOff(); // [2026-12-07] 시세 끄기 — 바깥에 묻지 않고 바로 끝냄(lib/priceOff.js)
  try {
    const res = await fetch("https://api.gold-api.com/price/XAU", {
      next: { revalidate: 300 }, // cache 5 min
    });
    const data = await res.json();
    return Response.json(data);
  } catch (err) {
    return Response.json({ error: "금 시세 조회 실패", detail: String(err) }, { status: 502 });
  }
}
