// app/insider/page.js
//
// [2026-12-07 신설] 내부자 매매 — 임원·대주주가 자기 회사 주식을 늘리거나 줄인 신고 모음
//   재성님: "허전해졌으니까 채울만한거 아이디어 내봐" → "1,2,3번 먼저" 중 1번(회사 사람들이 산 종목)
//
// 화면 구성
//   1. 최근 7일 — 주식을 늘린 회사(여러 사람이 같이 늘린 회사 → 대표·등기임원 → 지분율 변화가 큰 순)
//   2. 최근 7일 — 주식을 줄인 회사
//   3. 신고 내역(최근 14일, 최신 순) — 누가·직위·몇 주·신고 뒤 지분율·원문 링크
//   4. [2026-12-07 추가] 큰손 지분 변동 — 5% 이상 주주의 지분이 늘거나 준 신고(lib/bigHolders.js)
//
// 자료: 금융감독원 DART "임원ㆍ주요주주 특정증권등 소유상황보고서"(lib/insider.js). 주가(시세) 자료는 쓰지 않습니다.
//   그래서 "얼마어치"(금액)는 없고 "몇 주"와 "지분율"만 보여 줍니다.
// 비용 0. 서버가 저장해 둔 자료를 바로 보여 주고, 새로 받는 일은 매시 15분 예약 실행이 뒤에서 합니다.

import Link from "next/link";
import Header from "../../components/Header";
import AdSlot from "../../components/AdSlot";
import { getInsiderData, groupByCompany, roleText } from "../../lib/insider";
import { sharesText } from "../../lib/insiderView";
import { kstTodayIso } from "../../lib/disclosures";
// [2026-12-07 추가] 큰손 지분 변동(5% 이상 주주 신고)
import { getBigHolderData } from "../../lib/bigHolders";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "내부자 매매 — 임원·대주주가 주식을 산 종목, 국민연금·큰손 지분 변동 | 뉴스매매",
  description:
    "임원과 대주주가 자기 회사 주식을 늘리거나 줄인 신고를 금융감독원 DART 공시에서 모아 매시간 정리합니다. 대표이사·등기임원 매수 종목, 여러 임원이 함께 산 종목을 한눈에.",
  alternates: { canonical: "/insider" },
  openGraph: {
    title: "회사 사람들이 자기 회사 주식을 샀다 — 내부자 매매 모음",
    description: "대표이사·임원·대주주가 최근 7일 동안 주식을 늘린 회사와 줄인 회사. 금융감독원 공시 기준, 매시간 자동 정리.",
    type: "website",
    siteName: "뉴스매매",
    locale: "ko_KR",
  },
};

const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const dayText = (iso) => `${Number(iso.slice(5, 7))}.${iso.slice(8, 10)}(${DAY[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;
function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const rateText = (v) => (Number.isFinite(v) ? `${v > 0 ? "+" : ""}${Math.round(v * 100) / 100}%p` : "");

function CompanyTable({ rows, dir }) {
  if (!rows.length) return <p className="stock-text muted">최근 7일 동안 해당하는 신고가 없습니다.</p>;
  return (
    <div className="in-wrap">
      <table className="mk-table in-table in-co">
        <thead>
          <tr>
            <th>순위</th>
            <th>종목</th>
            <th>누가</th>
            <th className="num">{dir === "buy" ? "늘린 주식" : "줄인 주식"}</th>
            <th className="num">지분율 변화</th>
            <th>최근 신고</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g, i) => (
            <tr key={g.code}>
              <td className="mono">{i + 1}</td>
              <td>
                <Link href={`/stock/${g.code}`}>{g.name}</Link>
                <span className="mk-mkt">{g.market}</span>
              </td>
              <td>
                {g.count >= 2 && <span className="in-badge">{g.count}명</span>}
                {g.people.map((p) => `${p.role} ${p.who}`).join(", ")}
                {g.count > g.people.length ? ` 외 ${g.count - g.people.length}명` : ""}
              </td>
              <td className={`num mono ${dir === "buy" ? "in-buy" : "in-sell"}`}>
                {dir === "buy" ? "+" : "-"}
                {g.shares.toLocaleString("ko-KR")}주
              </td>
              <td className="num mono">{g.rateSum ? `${dir === "buy" ? "+" : "-"}${g.rateSum}%p` : "-"}</td>
              <td className="mono" style={{ whiteSpace: "nowrap" }}>
                {dayText(g.last)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function InsiderPage() {
  const [data, big] = await Promise.all([getInsiderData().catch(() => null), getBigHolderData().catch(() => null)]);
  // 큰손: 지분율이 실제로 바뀐 신고만, 변화가 큰 순(최근 7일)
  const bigRows = (big?.rows || []).filter((r) => r.diffRate);
  const today = kstTodayIso();
  const rows = data?.rows || [];
  const from = addDays(today, -7);
  const buys = groupByCompany(rows, "buy", from).slice(0, 30);
  const sells = groupByCompany(rows, "sell", from).slice(0, 30);
  const log = rows.filter((r) => r.diff).slice(0, 200);
  const bigUp = bigRows.filter((r) => r.date >= from && r.diffRate > 0).sort((a, b) => b.diffRate - a.diffRate).slice(0, 25);
  const bigDown = bigRows.filter((r) => r.date >= from && r.diffRate < 0).sort((a, b) => a.diffRate - b.diffRate).slice(0, 25);
  const stamp = data?.savedAt ? new Date(new Date(data.savedAt).getTime() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace("-", "/").replace("T", " ") : "";

  return (
    <div>
      <Header />
      <main className="stock-page market-page">
        <h1 className="mk-title">내부자 매매 · 임원·대주주가 주식을 늘린 종목</h1>
        <p className="stock-asof">
          금융감독원 DART 공시 기준 · 매시간 갱신{stamp ? ` · 마지막 갱신 ${stamp}` : ""}
        </p>

        {!data && (
          <section className="panel stock-section">
            <p className="stock-text muted">아직 받아 둔 자료가 없습니다. 잠시 뒤 새로 고쳐 주세요.</p>
          </section>
        )}

        {data && (
          <>
            <section className="panel stock-section">
              <h2 className="stock-h2">최근 7일 · 주식을 늘린 회사</h2>
              <p className="stock-text muted in-note">여러 사람이 같이 늘린 회사를 먼저, 그다음 대표·등기임원이 늘린 회사 순으로 놓았습니다.</p>
              <CompanyTable rows={buys} dir="buy" />
            </section>

            <AdSlot />

            <section className="panel stock-section">
              <h2 className="stock-h2">최근 7일 · 주식을 줄인 회사</h2>
              <CompanyTable rows={sells} dir="sell" />
            </section>

            <section className="panel stock-section">
              <h2 className="stock-h2">신고 내역 (최근 14일)</h2>
              {log.length === 0 ? (
                <p className="stock-text muted">신고 내역이 없습니다.</p>
              ) : (
                <div className="in-wrap">
                  <table className="mk-table in-table">
                    <thead>
                      <tr>
                        <th>신고일</th>
                        <th>종목</th>
                        <th>누가</th>
                        <th className="num">변동</th>
                        <th className="num">신고 뒤 지분율</th>
                        <th>원문</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((r) => (
                        <tr key={`${r.rceptNo}-${r.who}`}>
                          <td className="mono" style={{ whiteSpace: "nowrap" }}>
                            {dayText(r.date)}
                          </td>
                          <td>
                            <Link href={`/stock/${r.code}`}>{r.name}</Link>
                          </td>
                          <td>
                            {roleText(r)} {r.who}
                            {r.first && <span className="in-badge soft">새로 신고</span>}
                          </td>
                          <td className={`num mono ${r.first ? "" : r.diff > 0 ? "in-buy" : "in-sell"}`}>
                            {sharesText(r.diff)}
                            {!r.first && Number.isFinite(r.diffRate) && r.diffRate !== 0 ? <small className="in-rate"> {rateText(r.diffRate)}</small> : null}
                          </td>
                          <td className="num mono">{Number.isFinite(r.rate) ? `${r.rate}%` : "-"}</td>
                          <td>
                            <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.rceptNo}`} target="_blank" rel="noopener noreferrer">
                              보기
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {(bigUp.length > 0 || bigDown.length > 0) && (
          <section className="panel stock-section" id="big">
            <h2 className="stock-h2">큰손 지분 변동 · 5% 이상 주주 (최근 7일)</h2>
            <p className="stock-text muted in-note">
              국민연금·자산운용사·외국계 펀드·대주주처럼 지분 5% 이상을 가진 주주가 지분이 1%p 넘게 바뀌면 내는 신고입니다.
            </p>
            {[
              ["지분을 늘린 큰손", bigUp, "in-buy"],
              ["지분을 줄인 큰손", bigDown, "in-sell"],
            ].map(([title, list, cls]) =>
              list.length === 0 ? null : (
                <div key={title} className="in-wrap in-block">
                  <h3 className="mk-h3">{title}</h3>
                  <table className="mk-table in-table">
                    <thead>
                      <tr>
                        <th>신고일</th>
                        <th>종목</th>
                        <th>누가</th>
                        <th className="num">지분율 변화</th>
                        <th className="num">신고 뒤 지분율</th>
                        <th>사유 · 원문</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r) => (
                        <tr key={`${r.rceptNo}-${r.who}`}>
                          <td className="mono" style={{ whiteSpace: "nowrap" }}>
                            {dayText(r.date)}
                          </td>
                          <td>
                            <Link href={`/stock/${r.code}`}>{r.name}</Link>
                          </td>
                          <td>
                            {r.who}
                            {r.first && <span className="in-badge soft">새로 5% 넘김</span>}
                          </td>
                          <td className={`num mono ${cls}`}>{rateText(r.diffRate)}</td>
                          <td className="num mono">{r.rate}%</td>
                          <td className="in-why">
                            <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.rceptNo}`} target="_blank" rel="noopener noreferrer">
                              {r.why || "원문 보기"}
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </section>
        )}

        <section className="panel stock-section">
          <h2 className="stock-h2">내부자 매매, 이렇게 읽으세요</h2>
          <p className="stock-text">
            상장회사의 임원과 지분 10% 이상 주주는 자기 회사 주식 수가 바뀌면 5영업일 안에 금융감독원에 신고해야 합니다. 회사 사정을 가장 잘 아는
            사람들의 움직임이라 투자자들이 눈여겨보는 공시입니다. 특히 대표이사가 직접 늘렸거나, 여러 임원이 같은 시기에 함께 늘린 경우를 더
            무겁게 봅니다.
          </p>
          <p className="stock-text">
            다만 주식이 늘어난 이유가 모두 &quot;장에서 샀다&quot;는 아닙니다. 스톡옵션 행사, 증여, 상여로 받은 주식, 유상증자 참여도 같은 신고에
            섞여 있습니다. 줄어든 경우도 세금 납부나 증여처럼 회사 전망과 상관없는 이유가 많습니다. 정확한 사유와 거래 단가는 맨 오른쪽
            &quot;원문&quot;에서 확인하세요.
          </p>
        </section>

        <p className="stock-disclaimer">
          신고일 기준이라 실제 거래일과 며칠 차이가 날 수 있습니다. &quot;새로 신고&quot;는 새로 임원이 된 사람이 원래 갖고 있던 주식을 처음
          신고한 것으로, 순위에서는 뺐습니다. 금액은 주가 자료가 필요해 넣지 않았습니다. 투자 권유가 아닌 참고 자료입니다.
        </p>
      </main>
    </div>
  );
}
