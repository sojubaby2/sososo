// components/ManualBrief.js
//
// [2026-12-09 신설] 직접 쓴 브리핑(lib/briefs.js)을 보여 주는 화면 조각 — 목록 / 글 한 편
//   재성님: "ㅇㅇ 브리핑이라고 만들고". 시세를 끈 동안 app/briefing 화면이 이 조각을 씁니다.
//   숫자는 전부 기사에서 옮긴 것이라 글 끝에 출처 기사를 꼭 보여 줍니다.

import Link from "next/link";
import AdSlot from "./AdSlot";
import { KIND_LABEL, briefDateText, briefPath, sortedBriefs, vixZone } from "../lib/briefs";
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
  if (!view?.paras?.length) return null;
  return (
    <section className="bf-view" aria-label="브리핑 의견">
      <p className="bf-view-kicker">브리핑 의견</p>
      <h2>{view.title}</h2>
      {view.paras.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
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

export function BriefArticle({ brief, withTitleLink = false }) {
  return (
    <article className="bf-article">
      <p className="bf-kicker">
        <span className={`bf-kind ${brief.kind}`}>{KIND_LABEL[brief.kind]}</span>
        <BriefNewTag date={brief.date} />
        <time dateTime={brief.date}>{briefDateText(brief.date)}</time>
      </p>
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
