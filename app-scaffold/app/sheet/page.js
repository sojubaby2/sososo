// app/sheet/page.js
//
// [2026-12-01] 몰래보기(회사) 모드는 만든 날 바로 없앴습니다 — 재성님: "이건 그냥 다시 없애자, 광고가 안 떠서 안 되겠어"
//   머리띠 단추와 화면 코드는 지웠고, 혹시 이 주소(/sheet)로 들어오는 사람은 첫 화면으로 보냅니다.
//   (이 폴더째 지워도 됩니다. 지우면 이 주소는 "없는 페이지"가 됩니다.)

import { redirect } from "next/navigation";

export const metadata = { robots: { index: false, follow: false } };

export default function SheetPage() {
  redirect("/");
}
