import Header from "../../components/Header";

export const metadata = {
  // [2026-12-31] 검색엔진용 대표 주소 — www 주소 등으로 열려도 이 주소 하나로 합쳐서 보게 함
  alternates: { canonical: "/privacy" },
  title: "개인정보처리방침 | 뉴스매매",
  description: "뉴스매매의 개인정보 수집 및 이용, 쿠키, 광고 관련 처리방침입니다.",
};

export default function PrivacyPage() {
  return (
    <div>
      <Header />
      <main className="legal-page">
        <h1>개인정보처리방침</h1>
        <p className="legal-updated">최종 수정일: 2026년 8월 21일</p>

        <p>
          뉴스매매(이하 "본 서비스")는 이용자의 개인정보를 소중히 다루며, 이 개인정보처리방침을 통해 어떤 정보가 어떻게
          수집·이용되는지 안내합니다.
        </p>

        <h2>1. 회원가입 및 개인정보 수집</h2>
        <p>
          본 서비스는 별도의 회원가입이나 로그인 기능을 제공하지 않습니다. 따라서 이름, 이메일 주소, 전화번호 등
          이용자를 특정할 수 있는 개인정보를 이용자로부터 직접 수집하지 않습니다.
        </p>

        <h2>2. 광고 서비스 및 쿠키</h2>
        <p>
          본 서비스는 Google AdSense를 포함한 광고 서비스를 이용할 수 있습니다. Google을 비롯한 제3자 광고 파트너는
          쿠키(Cookie), 웹 비콘(Web Beacon), 광고 식별자 등을 이용해 이용자가 본 서비스 및 다른 웹사이트를 방문한
          기록을 바탕으로 관심 기반 맞춤 광고를 게재할 수 있습니다. 이 과정에서 IP 주소, 브라우저 종류, 방문 페이지,
          방문 시간 등의 정보가 수집될 수 있습니다.
        </p>
        <p>
          이용자는{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
            Google 광고 설정
          </a>
          에서 맞춤 광고를 비활성화할 수 있으며, Google의 데이터 처리 방식에 대해서는{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
            Google 파트너 사이트 관련 정책
          </a>
          에서 확인할 수 있습니다.
        </p>

        <h2>3. 서비스 운영에 사용되는 외부 인프라</h2>
        <p>본 서비스는 아래와 같은 외부 서비스를 이용해 운영되며, 각 서비스의 정책에 따라 접속 로그 등이 처리될 수 있습니다.</p>
        <ul>
          <li>Cloudflare — 웹사이트 호스팅</li>
          <li>Upstash — 데이터 저장(뉴스·종목 매칭 결과)</li>
          <li>네이버(NAVER API HUB) — 뉴스 검색 데이터 제공</li>
          <li>공공데이터포털(한국투자증권 Open API 등) — 주식 시세 데이터 제공</li>
          <li>Anthropic Claude API — 뉴스와 종목 자동 매칭 분석</li>
        </ul>

        <h2>4. 수집 정보의 이용 목적</h2>
        <p>
          위와 같이 수집되는 정보(주로 비식별 접속 로그)는 서비스 제공 및 운영, 오류 분석·개선, 광고 게재 목적으로만
          이용되며, 그 외의 목적으로 이용되지 않습니다.
        </p>

        <h2>5. 개인정보의 제3자 제공</h2>
        <p>
          본 서비스는 법령에 특별한 규정이 있는 경우를 제외하고 이용자의 정보를 제3자에게 제공하지 않습니다. 다만
          광고 서비스 제공을 위해 Google 등 광고 파트너가 자체 정책에 따라 정보를 수집·이용할 수 있습니다.
        </p>

        <h2>6. 아동의 개인정보</h2>
        <p>본 서비스는 만 14세 미만 아동을 대상으로 하지 않으며, 아동으로부터 개인정보를 의도적으로 수집하지 않습니다.</p>

        <h2>7. 개인정보처리방침의 변경</h2>
        <p>
          이 개인정보처리방침은 법령 또는 서비스 정책 변경에 따라 수정될 수 있으며, 변경 시 본 페이지를 통해
          공지합니다.
        </p>

        <h2>8. 문의</h2>
        <p>
          개인정보 처리와 관련한 문의 사항은{" "}
          <a href="/contact">문의 페이지</a>를 통해 연락해주시기 바랍니다.
        </p>
      </main>
    </div>
  );
}
