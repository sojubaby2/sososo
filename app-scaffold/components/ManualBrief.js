// components/ManualBrief.js
//
// [2026-12-09 신설] 직접 쓴 브리핑(lib/briefs.js)을 보여 주는 화면 조각 — 목록 / 글 한 편
//   재성님: "ㅇㅇ 브리핑이라고 만들고". 시세를 끈 동안 app/briefing 화면이 이 조각을 씁니다.
//   숫자는 전부 기사에서 옮긴 것이라 글 끝에 출처 기사를 꼭 보여 줍니다.

import Link from "next/link";
import AdSlot from "./AdSlot";
import { KIND_LABEL, briefDateText, briefPath, sortedBriefs, vixZone } from "../lib/briefs";
import BriefShare from "./BriefShare"; // [2026-12-29] "사진으로 공유" 단추
import { BriefSeenMark, BriefNewTag } from "./BriefNew"; // [2026-12-10] 새 글 표시·읽음 기록
import { themePath } from "../lib/themeSlug"; // [2026-12-09] 주목 테마 → 그 테마 종목 목록으로

// [2026-12-09] 재성님: "장마감 브리핑을 보면 너무 글씨만 있어 표라던가 차트라던가 그런 것들을 추가하면 좋을 듯"
//   본문 덩어리 종류에 그림 세 가지를 더했습니다(숫자는 전부 기사에서 옮긴 것).
//   · stats : 지수·환율 숫자 타일   { type: "stats", items: [{ label, value, change, dir: "up"|"down"|"flat" }] }
//   · bars  : 가운데 0을 기준으로 좌우로 뻗는 막대(수급·등락률)   { type: "bars", title, unit, note, items: [{ label, value }] }
//   · table : 표   { type: "table", title, head: [..], rows: [[..], ..] }
//   색은 우리 증시 관례대로 오른 것 빨강, 내린 것 파랑(--up / --down).
function Stats({ items }) {
  return (
    <div className="bf-stats">
      {items.map((x) => (
        <div key={x.label} className={`bf-stat ${x.dir || "flat"}`}>
          <span className="bf-stat-label">{x.label}</span>
          <b className="bf-stat-value mono">{x.value}</b>
          {x.change && <span className="bf-stat-change mono">{x.change}</span>}
        </div>
      ))}
    </div>
  );
}

function Bars({ title, unit = "", note, items }) {
  const max = Math.max(1e-9, ...items.map((x) => Math.abs(x.value)));
  // 등락률(%)은 소수 둘째 자리까지 맞춰서(-3% → -3.00%), 금액은 천 단위 쉼표
  const fmt = (v) => `${v > 0 ? "+" : ""}${unit === "%" ? v.toFixed(2) : v.toLocaleString("ko-KR")}${unit}`;
  return (
    <figure className="bf-bars">
      {title && <figcaption>{title}</figcaption>}
      <div className="bf-bars-rows" role="img" aria-label={`${title || "막대 그림"}: ${items.map((x) => `${x.label} ${fmt(x.value)}`).join(", ")}`}>
        {items.map((x) => {
          const w = (Math.abs(x.value) / max) * 100;
          const up = x.value >= 0;
          return (
            <div key={x.label} className="bf-bar-row">
              <span className="bf-bar-label">{x.label}</span>
              <span className="bf-bar-track">
                <span className="bf-bar-half left">{!up && <i className="down" style={{ width: `${w}%` }} />}</span>
                <span className="bf-bar-half right">{up && <i className="up" style={{ width: `${w}%` }} />}</span>
              </span>
              <span className={`bf-bar-value mono ${up ? "up" : "down"}`}>{fmt(x.value)}</span>
            </div>
          );
        })}
      </div>
      {note && <p className="bf-fig-note">{note}</p>}
    </figure>
  );
}

function Table({ title, head, rows }) {
  return (
    <figure className="bf-table">
      {title && <figcaption>{title}</figcaption>}
      <div className="bf-table-wrap">
        <table>
          {head && (
            <thead>
              <tr>
                {head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, k) => (
                  <td key={k}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

// [2026-12-21] 재성님: "브리핑 글씨가 너무 많은 것 같아. 글씨를 차트로 바꾸던가 표로 바꾸던가 좀 깔끔하게 한눈에 볼 수 있는 식으로"
//   글로 길게 풀던 내용을 그림으로 옮길 수 있게 덩어리 세 가지를 더했습니다(양식 규칙은 lib/briefs.js 맨 위 "13. 한눈에 보는 양식").
//   · line  : 시간 흐름 꺾은선(장중 지수 흐름·한 주 흐름)   { type: "line", title, unit, note, points: [{ label, value }] }  점 3~6개
//   · flow  : 원인 → 결과 화살표 상자("왜 올랐나/내렸나")     { type: "flow", title, items: [{ head, text }] }               상자 2~4개
//   · cards : 짧은 카드 묶음(속보가 몰린 테마·주요 뉴스)       { type: "cards", title, items: [{ tag, title, text, caution }] }
function LineChart({ title, unit = "", note, points }) {
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const n = points.length;
  // 가로 8~92%, 세로 26~78% 안에 점을 찍습니다(양 끝·위아래 숫자가 잘리지 않게 여백)
  //   숫자는 점 위에 적되, 양옆보다 낮은 점(골짜기)은 선과 겹치지 않게 점 아래에 적습니다.
  const xy = points.map((p, i) => ({
    x: 8 + (n === 1 ? 42 : (i / (n - 1)) * 84),
    y: 26 + (1 - (p.value - min) / span) * 52,
    below: i > 0 && i < n - 1 && p.value < points[i - 1].value && p.value < points[i + 1].value,
  }));
  const fmt = (v) => `${v.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}${unit}`;
  return (
    <figure className="bf-line">
      {title && <figcaption>{title}</figcaption>}
      <div className="bf-line-plot" role="img" aria-label={`${title || "흐름 그림"}: ${points.map((p) => `${p.label} ${fmt(p.value)}`).join(" → ")}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={xy.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((p, i) => (
          <span key={i} className="bf-line-pt" style={{ left: `${xy[i].x}%`, top: `${xy[i].y}%` }}>
            <i />
            <b className={`mono ${xy[i].below ? "below" : ""}`}>{fmt(p.value)}</b>
          </span>
        ))}
      </div>
      <div className="bf-line-x" aria-hidden="true">
        {points.map((p, i) => (
          <span key={i} style={{ left: `${xy[i].x}%` }}>
            {p.label}
          </span>
        ))}
      </div>
      {note && <p className="bf-fig-note">{note}</p>}
    </figure>
  );
}

function Flow({ title, items }) {
  return (
    <figure className="bf-flow">
      {title && <figcaption>{title}</figcaption>}
      <ol>
        {items.map((x, i) => (
          <li key={i}>
            <b>{x.head}</b>
            <span>{x.text}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Cards({ title, items }) {
  return (
    <figure className="bf-cards">
      {title && <figcaption>{title}</figcaption>}
      <div className="bf-cards-grid">
        {items.map((c, i) => (
          <div key={i} className="bf-card">
            {c.tag && <span className="bf-card-tag">{c.tag}</span>}
            <b className="bf-card-title">{c.title}</b>
            {c.text && <p>{c.text}</p>}
            {c.caution && (
              <p className="bf-card-caution">
                <i>조심</i>
                {c.caution}
              </p>
            )}
          </div>
        ))}
      </div>
    </figure>
  );
}

// [2026-12-18] 본문 사이 광고 자리 — 그동안 브리핑은 글 맨 끝에만 광고가 있어서(휴대폰 화면 15장 아래) 거의 안 보였습니다.
//   글 흐름을 끊지 않게 소제목(h2) 바로 앞에만 둡니다. 긴 글(덩어리 16개 이상)은 1/3·2/3 지점에 가까운 소제목 앞 2개,
//   짧은 글은 가운데에 가까운 소제목 앞 1개. 칼럼 본문과 같은 광고 종류(inArticle)를 씁니다.
function adSpots(body) {
  const heads = body.map((b, i) => (b.type === "h2" ? i : -1)).filter((i) => i > 0);
  const out = new Set();
  for (const f of body.length >= 16 ? [1 / 3, 2 / 3] : [1 / 2]) {
    const target = body.length * f;
    let best = -1;
    for (const i of heads) {
      if (out.has(i)) continue;
      if (best < 0 || Math.abs(i - target) < Math.abs(best - target)) best = i;
    }
    if (best > 0) out.add(best);
  }
  return out;
}

function Body({ body, ads = false }) {
  const spots = ads ? adSpots(body) : null;
  return body.flatMap((b, i) => [
    spots?.has(i) ? <AdSlot key={`ad-${i}`} kind="inArticle" /> : null,
    b.type === "h2" ? (
      <h2 key={i}>{b.text}</h2>
    ) : b.type === "ul" ? (
      <ul key={i}>
        {b.items.map((t, k) => (
          <li key={k}>{t}</li>
        ))}
      </ul>
    ) : b.type === "stats" ? (
      <Stats key={i} items={b.items} />
    ) : b.type === "bars" ? (
      <Bars key={i} {...b} />
    ) : b.type === "table" ? (
      <Table key={i} {...b} />
    ) : b.type === "line" ? (
      <LineChart key={i} {...b} />
    ) : b.type === "flow" ? (
      <Flow key={i} {...b} />
    ) : b.type === "cards" ? (
      <Cards key={i} {...b} />
    ) : (
      <p key={i}>{b.text}</p>
    ),
  ]);
}

// [2026-12-09] 공포지수 칸 — 재성님: "브리핑에 항상 공포지수 넣을 수 있어?"
//   미국 변동성지수(VIX)를 눈금 위에 표시. 값은 기사에서 옮긴 것이라 출처·기준일을 같이 보여 줍니다.
function FearBox({ fear }) {
  const v = fear?.vix;
  if (!v || !Number.isFinite(v.value)) return null;
  const zone = vixZone(v.value);
  const diff = Number.isFinite(v.prev) ? Math.round((v.value - v.prev) * 100) / 100 : null;
  const pos = Math.max(2, Math.min(98, (v.value / 40) * 100)); // 눈금은 0~40
  return (
    <section className={`bf-fear ${zone.key}`} aria-label="공포지수">
      <div className="bf-fear-head">
        <span className="bf-fear-name">공포지수 (미국 VIX)</span>
        <b className="bf-fear-num mono">{v.value.toFixed(2)}</b>
        <span className="bf-fear-zone">{zone.label}</span>
        {diff !== null && (
          <span className="bf-fear-diff mono">
            전날보다 {diff > 0 ? "+" : ""}
            {diff.toFixed(2)}
          </span>
        )}
      </div>
      <div className="bf-fear-bar" aria-hidden="true">
        <i style={{ left: `${pos}%` }} />
      </div>
      <div className="bf-fear-scale" aria-hidden="true">
        <span>안정</span>
        <span>보통</span>
        <span>불안</span>
        <span>공포</span>
      </div>
      {fear.fng && Number.isFinite(fear.fng.value) && (
        <p className="bf-fear-note">
          CNN 공포·탐욕 지수 <b className="mono">{fear.fng.value}</b> ({fear.fng.label})
        </p>
      )}
      {fear.note && <p className="bf-fear-note">{fear.note}</p>}
      <p className="bf-fear-src">
        {briefDateText(v.date)} 뉴욕 증시 마감 기준 · 숫자가 높을수록 시장이 불안하다는 뜻 · 출처{" "}
        <a href={v.source.url} target="_blank" rel="noopener noreferrer nofollow">
          {v.source.name}
        </a>
      </p>
    </section>
  );
}

// [2026-12-09] 장전 브리핑의 "오늘 주목할 테마" — 재성님: "새벽 미국장 분석 후 주도예상테마"
//   테마마다 미국 근거 → 한국 연결 → 조심할 점을 같이 보여 줍니다(사라는 말이 아니라 근거를 보여 주는 칸).
function ThemeCards({ themes }) {
  if (!themes?.length) return null;
  return (
    <section className="bf-themes" aria-label="오늘 주목할 테마">
      <h2>오늘 주목할 테마</h2>
      <ol>
        {themes.map((t, i) => {
          const href = themePath(t.name);
          return (
            <li key={t.name}>
              <div className="bf-theme-head">
                <span className="bf-theme-no mono">{i + 1}</span>
                {href !== "/themes" ? (
                  <Link href={href} className="bf-theme-name">
                    {t.name} <small>관련 종목 보기 →</small>
                  </Link>
                ) : (
                  <b className="bf-theme-name">{t.name}</b>
                )}
              </div>
              <dl>
                {t.us && (
                  <>
                    <dt>미국에서</dt>
                    <dd>{t.us}</dd>
                  </>
                )}
                {t.kr && (
                  <>
                    <dt>한국에서는</dt>
                    <dd>{t.kr}</dd>
                  </>
                )}
                {t.caution && (
                  <>
                    <dt className="warn">조심할 점</dt>
                    <dd>{t.caution}</dd>
                  </>
                )}
              </dl>
            </li>
          );
        })}
      </ol>
      <p className="bf-themes-note">
        미국에서 움직인 업종이 한국에서 그대로 움직이지 않는 날도 많습니다. 예상이 아니라 &quot;오늘 눈여겨볼 곳&quot;으로 읽어 주세요. 투자 권유가
        아닙니다.
      </p>
    </section>
  );
}

// [2026-12-09] 브리핑 의견 — 재성님: "뉴스를 참조해서 작성하되, 종합적 내용을 판단 후 너의 의견도 넣어서 브리핑을 할 것"
//   기사에서 옮긴 "사실"과 섞이지 않게 따로 칸을 두고, 해석이라는 점을 밝힙니다.
function ViewBox({ view }) {
  if (!view?.title) return null;
  // [2026-12-21] 새 양식(한눈에 보기): 긴 문단 대신 ① 방향 딱지 ② 지난 의견 채점 한 줄 ③ 좋게 보는 근거 / 걱정되는 점 두 칸 ④ 판단이 바뀌는 신호 3개.
  //   예전 글(paras 만 있는 글)은 예전 모양 그대로 나옵니다.
  const LOOK = { hit: "맞음", half: "절반", miss: "빗나감" };
  const good = view.reasons?.up || [];
  const bad = view.reasons?.down || [];
  return (
    <section className="bf-view" aria-label="브리핑 의견">
      <p className="bf-view-kicker">
        브리핑 의견
        {view.stance?.label && <span className={`bf-view-stance ${view.stance.dir || "flat"}`}>{view.stance.label}</span>}
      </p>
      <h2>{view.title}</h2>
      {view.lookback?.text && (
        <p className="bf-view-look">
          <span className={`bf-look ${view.lookback.result || "half"}`}>지난 의견 {LOOK[view.lookback.result] || "절반"}</span>
          {view.lookback.text}
        </p>
      )}
      {(view.paras || []).map((t, i) => (
        <p key={i}>{t}</p>
      ))}
      {(good.length > 0 || bad.length > 0) && (
        <div className="bf-view-cols">
          {good.length > 0 && (
            <div className="up">
              <p className="bf-view-sub">좋게 보는 근거</p>
              <ul>
                {good.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {bad.length > 0 && (
            <div className="down">
              <p className="bf-view-sub">걱정되는 점</p>
              <ul>
                {bad.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {view.watch?.length > 0 && (
        <>
          <p className="bf-view-sub">이걸 보면 판단이 바뀝니다</p>
          <ul>
            {view.watch.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </>
      )}
      <p className="bf-view-note">위 내용은 기사에 나온 사실을 종합한 해석이며, 틀릴 수 있습니다. 특정 종목을 사거나 팔라는 권유가 아닙니다.</p>
    </section>
  );
}

// [2026-12-22] 재성님(다른 서비스의 한 장짜리 시황 화면을 보여 주며): "브리핑 화면이 이런 식으로 한눈에 싹 들어오면 좋을 것 같은데"
//   새 양식(v: 2) 글은 위에서 아래로 길게 늘어놓지 않고 "판" 모양으로 보여 줍니다.
//   ① 맨 위: 제목 + 숫자 타일 한 줄(본문의 첫 stats 를 끌어올림)
//   ② 가운데: 칸(패널)들을 PC에서 2줄로 나란히 — "한눈에 보기"(points) · 공포지수 · 소제목(h2)마다 한 칸 · 주목 테마
//   ③ 맨 아래: 브리핑 의견(가로 전체) · 출처
//   글 쓰는 양식(lib/briefs.js)은 그대로이고 보여 주는 모양만 바뀝니다. 예전 글(v 없음)은 예전 모양 그대로입니다.
//   모양은 globals.css 맨 아래 "[2026-12-22] 브리핑 판 모양". 휴대폰에서는 칸이 한 줄로 쌓입니다.
function sectionsOf(body) {
  const out = [];
  let cur = { title: null, blocks: [] };
  for (const b of body) {
    if (b.type === "h2") {
      if (cur.title || cur.blocks.length) out.push(cur);
      cur = { title: b.text, blocks: [] };
    } else cur.blocks.push(b);
  }
  if (cur.title || cur.blocks.length) out.push(cur);
  return out.filter((x) => x.blocks.length);
}

// 칸 높이 어림(픽셀). 정확할 필요는 없고 두 줄 길이를 비슷하게 맞추는 데만 씁니다. PC 칸 폭(약 500px)에서 실제로 재 본 값에 맞췄습니다.
const lines = (t, per) => Math.max(1, Math.ceil(String(t || "").length / per));
const noteH = (note) => (note ? 10 + lines(note, 52) * 18 : 0);
function blockHeight(b) {
  if (b.type === "p") return lines(b.text, 40) * 25;
  if (b.type === "ul") return b.items.reduce((a, t) => a + lines(t, 38) * 25 + 6, 0);
  if (b.type === "stats") return Math.ceil(b.items.length / 2) * 96;
  if (b.type === "bars") return 30 + b.items.length * 27 + noteH(b.note);
  if (b.type === "table") return (b.title ? 30 : 0) + 40 + b.rows.reduce((a, r) => a + 20 + Math.max(...r.map((c) => lines(c, 20))) * 20, 0) + noteH(b.note);
  if (b.type === "line") return 215 + noteH(b.note);
  if (b.type === "flow") return (b.title ? 30 : 0) + 30 + Math.max(...b.items.map((x) => lines(x.head, Math.floor(30 / b.items.length)) * 22 + lines(x.text, Math.floor(34 / b.items.length)) * 20));
  if (b.type === "cards") return (b.title ? 30 : 0) + b.items.reduce((a, c) => a + 54 + lines(c.title, 30) * 22 + lines(c.text, 40) * 21 + (c.caution ? 26 + lines(c.caution, 38) * 20 : 0), 0);
  return 40;
}
// 칸 하나 = 위아래 여백·소제목(66) + 덩어리들 + 덩어리 사이 줄(33씩)
const panelHeight = (blocks) => 66 + blocks.reduce((a, b) => a + blockHeight(b), 0) + Math.max(0, blocks.length - 1) * 33;
// 두 줄 길이 차이가 가장 작아지게 칸을 나눕니다(칸이 10개 안팎이라 모든 경우를 다 따져 봅니다). 첫 칸("한눈에 보기")은 항상 왼쪽 위.
function boardColumns(cells) {
  const n = cells.length;
  let best = 0;
  let bestDiff = Infinity;
  for (let mask = 0; mask < 1 << Math.min(n, 14); mask += 2) {
    let d = 0;
    for (let i = 0; i < n; i++) d += (mask >> i) & 1 ? -(cells[i].h + 14) : cells[i].h + 14;
    if (Math.abs(d) < bestDiff) {
      bestDiff = Math.abs(d);
      best = mask;
    }
  }
  return [cells.filter((_, i) => !((best >> i) & 1)), cells.filter((_, i) => (best >> i) & 1)];
}

function BoardArticle({ brief, withTitleLink }) {
  const topIdx = brief.body.findIndex((b) => b.type === "stats");
  const top = topIdx >= 0 ? brief.body[topIdx] : null;
  const sections = sectionsOf(brief.body.filter((_, i) => i !== topIdx));
  // [2026-12-22] 재성님: "PC로 봤을 때 좀 내려 보면 좌측이 휑 비어 있어" — 칸을 순서대로만 채우면 한쪽 줄이 먼저 끝나 아래가 비었습니다.
  //   칸마다 대략의 높이를 어림해서 "지금 더 짧은 줄"에 다음 칸을 넣어 두 줄 길이를 맞춥니다(boardColumns).
  //   그래도 남는 차이는 짧은 줄의 마지막 칸을 아래로 늘려 메웁니다(globals.css ".bf-col > .bf-cell:last-child").
  //   휴대폰에서는 줄 구분 없이 원래 순서(order)대로 한 줄로 쌓입니다.
  const cells = [
    {
      h: 66 + brief.points.reduce((a, t) => a + lines(t, 40) * 22 + 11, 0),
      el: (
        <section className="bf-panel" aria-label="한눈에 보기">
          <h2>한눈에 보기</h2>
          <ul className="bf-points">
            {brief.points.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      ),
    },
    Number.isFinite(brief.fear?.vix?.value) ? { h: 160, el: <FearBox fear={brief.fear} /> } : null,
    ...sections.map((sec) => ({
      h: panelHeight(sec.blocks),
      el: (
        <section className="bf-panel bf-body">
          {sec.title && <h2>{sec.title}</h2>}
          <Body body={sec.blocks} />
        </section>
      ),
    })),
    brief.themes?.length
      ? { h: 110 + brief.themes.reduce((a, t) => a + 84 + (lines(t.us, 34) + lines(t.kr, 34) + lines(t.caution, 34)) * 25, 0), el: <ThemeCards themes={brief.themes} /> }
      : null,
    brief.review
      ? {
          h: 80 + lines(brief.review, 40) * 25,
          el: (
            <section className="bf-panel bf-review" aria-label="전날 돌아보기">
              <h2>어제 꼽은 테마는 어땠나</h2>
              <p>{brief.review}</p>
            </section>
          ),
        }
      : null,
  ]
    .filter(Boolean)
    .map((x, i) => ({ ...x, i }));
  const cols = boardColumns(cells);
  return (
    <article className="bf-article v2">
      <div className="bf-kicker">
        <span className={`bf-kind ${brief.kind}`}>{KIND_LABEL[brief.kind]}</span>
        <BriefNewTag date={brief.date} />
        <time dateTime={brief.date}>{briefDateText(brief.date)}</time>
        <BriefShare path={briefPath(brief)} slug={brief.slug} title={brief.title} />
      </div>
      {withTitleLink ? (
        <h2 className="bf-title">
          <Link href={briefPath(brief)}>{brief.title}</Link>
        </h2>
      ) : (
        <h1 className="bf-title">{brief.title}</h1>
      )}
      <p className="bf-lead">{brief.lead}</p>
      {top && <Stats {...top} />}
      <div className="bf-board">
        {cols.map((col, c) => (
          <div key={c} className="bf-col">
            {col.map((x) => (
              <div key={x.i} className="bf-cell" style={{ order: x.i }} data-est={x.h}>
                {x.el}
              </div>
            ))}
          </div>
        ))}
      </div>
      {/* [2026-12-22] 재성님: "모바일로 보면 중간중간 광고가 너무 많고" → 이 자리 광고는 PC에서만 냅니다(휴대폰에서는 글 맨 끝 광고 하나만 직접 넣음). */}
      <div className="desk-only">
        <AdSlot kind="inArticle" />
      </div>
      <ViewBox view={brief.view} />
      {brief.after?.length > 0 && (
        <div className="bf-body">
          <Body body={brief.after} />
        </div>
      )}
      <section className="bf-sources" aria-label="출처">
        <h2>출처</h2>
        <ul>
          {brief.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">
                {s.name} · {s.title}
              </a>
            </li>
          ))}
        </ul>
        <p className="bf-note">
          지수·등락률·수급 숫자는 위 기사에 실린 내용을 옮긴 것입니다. 집계 시점에 따라 기사마다 조금씩 다를 수 있습니다. 투자 권유가 아닌 참고
          자료이며, 투자 판단과 책임은 본인에게 있습니다.
        </p>
      </section>
    </article>
  );
}

export function BriefArticle({ brief, withTitleLink = false }) {
  if (brief.v === 2) return <BoardArticle brief={brief} withTitleLink={withTitleLink} />;
  return (
    <article className="bf-article">
      <div className="bf-kicker">
        <span className={`bf-kind ${brief.kind}`}>{KIND_LABEL[brief.kind]}</span>
        <BriefNewTag date={brief.date} />
        <time dateTime={brief.date}>{briefDateText(brief.date)}</time>
        <BriefShare path={briefPath(brief)} slug={brief.slug} title={brief.title} />
      </div>
      {withTitleLink ? (
        <h2 className="bf-title">
          <Link href={briefPath(brief)}>{brief.title}</Link>
        </h2>
      ) : (
        <h1 className="bf-title">{brief.title}</h1>
      )}
      <p className="bf-lead">{brief.lead}</p>
      <ul className="bf-points">
        {brief.points.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
      <FearBox fear={brief.fear} />
      <div className="bf-body">
        <Body body={brief.body} ads />
      </div>
      <ThemeCards themes={brief.themes} />
      <ViewBox view={brief.view} />
      {brief.review && (
        <section className="bf-review" aria-label="전날 돌아보기">
          <h2>어제 꼽은 테마는 어땠나</h2>
          <p>{brief.review}</p>
        </section>
      )}
      {brief.after?.length > 0 && (
        <div className="bf-body">
          <Body body={brief.after} />
        </div>
      )}
      <section className="bf-sources" aria-label="출처">
        <h2>출처</h2>
        <ul>
          {brief.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">
                {s.name} · {s.title}
              </a>
            </li>
          ))}
        </ul>
        <p className="bf-note">
          지수·등락률·수급 숫자는 위 기사에 실린 내용을 옮긴 것입니다. 집계 시점에 따라 기사마다 조금씩 다를 수 있습니다. 투자 권유가 아닌 참고
          자료이며, 투자 판단과 책임은 본인에게 있습니다.
        </p>
      </section>
    </article>
  );
}

export function BriefIndex() {
  const list = sortedBriefs();
  const [latest, ...rest] = list;
  return (
    <main className="legal-page bf-page">
      {!latest ? (
        <>
          <h1>브리핑</h1>
          <p>첫 브리핑이 곧 올라옵니다.</p>
        </>
      ) : (
        <>
          <p className="bf-page-title">브리핑 · 장전과 장마감을 기사로 정리합니다</p>
          <BriefSeenMark slug={latest.slug} />
          <BriefArticle brief={latest} />
          <AdSlot />
          {rest.length > 0 && (
            <section className="bf-older">
              <h2>지난 브리핑</h2>
              <ul>
                {rest.map((b) => (
                  <li key={b.slug}>
                    <Link href={briefPath(b)}>
                      <span className={`bf-kind ${b.kind}`}>{KIND_LABEL[b.kind]}</span>
                      <BriefNewTag date={b.date} />
                      <b>{b.title}</b>
                      <time dateTime={b.date}>{briefDateText(b.date)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export function BriefPage({ brief }) {
  const list = sortedBriefs();
  const i = list.findIndex((b) => b.slug === brief.slug);
  const newer = i > 0 ? list[i - 1] : null;
  const older = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  return (
    <main className="legal-page bf-page">
      <Link href="/briefing" className="blog-back-link">
        ← 브리핑 목록으로
      </Link>
      {i === 0 && <BriefSeenMark slug={brief.slug} />}
      <BriefArticle brief={brief} />
      <AdSlot />
      <nav className="bf-pager" aria-label="다른 브리핑">
        {older ? <Link href={briefPath(older)}>← {briefDateText(older.date)} {KIND_LABEL[older.kind]}</Link> : <span />}
        {newer ? <Link href={briefPath(newer)}>{briefDateText(newer.date)} {KIND_LABEL[newer.kind]} →</Link> : <span />}
      </nav>
    </main>
  );
}
