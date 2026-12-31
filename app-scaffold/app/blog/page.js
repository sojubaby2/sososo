import { Fragment } from "react";
import Link from "next/link";
import Header from "../../components/Header";
// [2026-10-27 추가] 애드센스 광고 칸(번호는 lib/ads.js)
import AdSlot from "../../components/AdSlot";
import BlogThumbnail from "../../components/BlogThumbnail";
// [2026-09-14 변경] 칼럼 글을 lib/blogPosts.js 한 파일에만 쌓지 않고
// lib/blogPostsModern.js로 나눴기 때문에, 둘을 합쳐주는 lib/allBlogPosts.js를
// 읽도록 바꿈 (자세한 이유는 그 파일 주석 참고).
import { blogPosts } from "../../lib/allBlogPosts";

export const metadata = {
  // [2026-12-31] 검색엔진용 대표 주소 — www 주소 등으로 열려도 이 주소 하나로 합쳐서 보게 함
  alternates: { canonical: "/blog" },
  title: "경제 역사·주식 이야기 칼럼 | 뉴스매매",
  description: "빅맥지수부터 튤립 버블까지 — 알아두면 재밌는 경제역사 이야기.",
};

// [2026-12-18] 목록 사이 광고 — 그동안 광고가 목록 맨 끝(휴대폰 화면 26장 아래)에만 있어서 거의 안 보였습니다.
//   6번째·30번째 글 뒤에 하나씩 넣고, 맨 끝 광고는 그대로 둡니다. 자리를 바꾸려면 아래 숫자만 고치면 됩니다.
const LIST_AD_AFTER = [6, 30];

export default function BlogListPage() {
  const posts = [...blogPosts].sort((a, b) => (a.date < b.date ? 1 : -1));
  // 광고 자리에서 목록을 끊어 여러 묶음으로 나눕니다(묶음 사이에 광고)
  const cuts = [0, ...LIST_AD_AFTER.filter((n) => n < posts.length), posts.length];
  const chunks = cuts.slice(0, -1).map((from, i) => posts.slice(from, cuts[i + 1]));

  return (
    <div>
      <Header />
      <main className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
        <div className="blog-intro">
          <h1 className="blog-title">칼럼</h1>
          <p className="blog-subtitle">알아두면 재밌는 경제역사 이야기를 모았습니다.</p>
        </div>

        {chunks.map((chunk, ci) => (
        <Fragment key={ci}>
        {ci > 0 && <AdSlot />}
        <div className="blog-list" style={ci > 0 ? { marginTop: 12 } : undefined}>
          {chunk.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="blog-card">
              <BlogThumbnail slug={post.slug} size="small" />
              <div className="blog-card-body">
                <div className="blog-card-meta">
                  <span>{post.date}</span>
                  <span>·</span>
                  <span>{post.readMinutes}분 읽기</span>
                </div>
                <h2 className="blog-card-title">{post.title}</h2>
                <p className="blog-card-excerpt">{post.excerpt}</p>
              </div>
            </Link>
          ))}
        </div>
        </Fragment>
        ))}

        {/* [2026-10-27] 광고 — 칼럼 목록 아래 */}
        <AdSlot />
      </main>
    </div>
  );
}
