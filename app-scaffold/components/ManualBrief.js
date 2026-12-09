// components/ManualBrief.js
//
// [2026-12-09 신설] 직접 쓴 브리핑(lib/briefs.js)을 보여 주는 화면 조각 — 목록 / 글 한 편
//   재성님: "ㅇㅇ 브리핑이라고 만들고". 시세를 끈 동안 app/briefing 화면이 이 조각을 씁니다.
//   숫자는 전부 기사에서 옮긴 것이라 글 끝에 출처 기사를 꼭 보여 줍니다.

import Link from "next/link";
import AdSlot from "./AdSlot";
import { KIND_LABEL, briefDateText, briefPath, sortedBriefs } from "../lib/briefs";

function Body({ body }) {
  return body.map((b, i) =>
    b.type === "h2" ? (
      <h2 key={i}>{b.text}</h2>
    ) : b.type === "ul" ? (
      <ul key={i}>
        {b.items.map((t, k) => (
          <li key={k}>{t}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{b.text}</p>
    )
  );
}

export function BriefArticle({ brief, withTitleLink = false }) {
  return (
    <article className="bf-article">
      <p className="bf-kicker">
        <span className={`bf-kind ${brief.kind}`}>{KIND_LABEL[brief.kind]}</span>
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
      <div className="bf-body">
        <Body body={brief.body} />
      </div>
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
      <BriefArticle brief={brief} />
      <AdSlot />
      <nav className="bf-pager" aria-label="다른 브리핑">
        {older ? <Link href={briefPath(older)}>← {briefDateText(older.date)} {KIND_LABEL[older.kind]}</Link> : <span />}
        {newer ? <Link href={briefPath(newer)}>{briefDateText(newer.date)} {KIND_LABEL[newer.kind]} →</Link> : <span />}
      </nav>
    </main>
  );
}
