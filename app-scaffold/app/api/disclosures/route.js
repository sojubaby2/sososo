// app/api/disclosures/route.js
//
// [2026-11-03 신설] 공시 일정 자료를 그대로 내려주는 창구.
//   새 사이트(Cloudflare)에서 DART 호출이 자주 시간 초과로 실패해서, 예전 Vercel 주소에서 받은 자료를
//   이 창구로 넘겨받아 씁니다(lib/disclosures.js의 fromVercel 참고). 사람이 열어 봐도 됩니다:
//   https://newsmeme.co.kr/api/disclosures — 비어 있으면 error 칸에 이유가 나옵니다.

import { getDisclosureData } from "../../../lib/disclosures";
import { fetchDocText, docCells, parseDeal, parseEarnings, parseEarningsChange } from "../../../lib/dartDoc";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  // [2026-12-07] 점검용: /api/disclosures?doc=접수번호 → 그 공시 문서의 표 칸과, 거기서 꺼낸 요약을 보여 줍니다.
  //   (실적·수주 한 줄 요약이 안 붙는 공시가 있을 때 양식을 확인하는 용도 — DART에 공개된 문서 내용뿐입니다)
  const doc = new URL(request.url).searchParams.get("doc");
  if (doc && /^\d{14}$/.test(doc)) {
    const xml = await fetchDocText(doc);
    const cells = xml ? docCells(xml) : [];
    return Response.json(
      {
        rceptNo: doc,
        where: process.env.VERCEL ? "vercel" : "cloudflare",
        got: xml === undefined ? "못 받음" : xml === null ? "문서 없음" : `${xml.length}자`,
        deal: cells.length ? parseDeal(cells) : null,
        earn: cells.length ? parseEarnings(cells) : null,
        earnChange: cells.length ? parseEarningsChange(cells) : null,
        cells: cells.slice(0, 260),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const data = await getDisclosureData();
  if (!data) {
    return Response.json(
      { recent: [], events: [], error: "지금 DART에서 공시를 받아오지 못했습니다." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}
