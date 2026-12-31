// lib/usMatch.js
//
// [2026-12-30 신설] 속보에서 미국 종목 찾기 + [미국]/[해외] 구분. AI를 부르지 않는 글자 비교라 비용 0원.
//   재성님: "해외뉴스도 띄우고싶거든 번역된 한국말로 … 제목 앞에 [해외] 또는 [미국] 표시 … 관련주도 나스닥 관련주를"
//   종목 자료는 관련주 화면과 같은 lib/usThemeData.json(미국 테마별 종목)입니다. 서버에서만 씁니다(자료가 커서 화면 코드에 넣지 말 것).

import rawThemes from "./usThemeData.json";
import krThemeRows from "./themeData.json";

// 티커 → { t, n(한국어 이름), th(대표 미국 테마), kr(이어지는 한국 테마들) }
//   대표 테마 = 그 종목이 가장 앞에 적힌 테마(같으면 종목 수가 적은 쪽). 묶음 성격의 테마(M7·새내기주·배당주 등)는 맨 나중.
const WIDE = /M7|새내기|배당주|미국 상장|밈 주식|공급망|스타게이트|빅테크\(M7\)/;
// 위 규칙으로 고르면 어색한 큰 회사는 직접 정함
const MAIN = { TSLA: "전기차", PFE: "빅파마", INTC: "파운드리(위탁생산)", LLY: "비만치료제(대형)", ORCL: "클라우드 3사", IBM: "양자컴퓨터(빅테크)" };
const US = new Map();
{
  const best = new Map();
  for (const th of rawThemes) {
    if (th.etf) continue;
    th.stocks.forEach(([t, n], i) => {
      const score = MAIN[t] === th.theme ? -1 : (WIDE.test(th.theme) ? 1000 : 0) + i * 20 + th.stocks.length;
      const cur = US.get(t);
      if (!cur) US.set(t, { t, n: n.replace(/\(.*\)$/, "").trim(), th: th.theme, kr: [...th.kr] });
      else if (score < best.get(t)) {
        cur.th = th.theme;
        cur.kr = [...new Set([...th.kr, ...cur.kr])];
      } else for (const k of th.kr) if (!cur.kr.includes(k)) cur.kr.push(k);
      best.set(t, Math.min(score, best.get(t) ?? Infinity));
    });
  }
}
export const usStock = (t) => US.get(String(t || "").toUpperCase()) || null;

// 영어 기사 제목에 나오는 회사 이름 → 티커(많이 나오는 회사만). 여기 없는 회사는 "$NVDA"처럼 티커가 적혀 있어야 잡힙니다.
const EN = {
  AAPL: "Apple", MSFT: "Microsoft", GOOGL: "Alphabet|Google", AMZN: "Amazon", META: "Meta|Meta Platforms|Facebook", NVDA: "Nvidia", TSLA: "Tesla",
  AMD: "AMD|Advanced Micro Devices", AVGO: "Broadcom", MRVL: "Marvell", CBRS: "Cerebras", ARM: "Arm Holdings", QCOM: "Qualcomm", INTC: "Intel", TSM: "TSMC|Taiwan Semiconductor",
  MU: "Micron", SMCI: "Super Micro|Supermicro", DELL: "Dell", VRT: "Vertiv", ANET: "Arista", CRWV: "CoreWeave", CSCO: "Cisco", SNDK: "SanDisk|Sandisk", WDC: "Western Digital", STX: "Seagate",
  ASML: "ASML", AMAT: "Applied Materials", LRCX: "Lam Research", KLAC: "KLA", TXN: "Texas Instruments", ADI: "Analog Devices", GLW: "Corning", NBIS: "Nebius", ORCL: "Oracle", IBM: "IBM", HPE: "Hewlett Packard Enterprise",
  GEV: "GE Vernova", ETN: "Eaton", PLTR: "Palantir", NOW: "ServiceNow", CRM: "Salesforce", ADBE: "Adobe", SNOW: "Snowflake", INTU: "Intuit", WDAY: "Workday", NET: "Cloudflare",
  CRWD: "CrowdStrike", PANW: "Palo Alto Networks|Palo Alto", FTNT: "Fortinet", ZS: "Zscaler", OKTA: "Okta", IONQ: "IonQ", RGTI: "Rigetti", QBTS: "D-Wave", HON: "Honeywell",
  UBER: "Uber", LYFT: "Lyft", LCID: "Lucid", NIO: "Nio", XPEV: "XPeng|Xpeng", GM: "GM|General Motors", F: "Ford", STLA: "Stellantis", TM: "Toyota", HMC: "Honda",
  ACHR: "Archer Aviation", OKLO: "Oklo", SMR: "NuScale", CEG: "Constellation Energy", VST: "Vistra", CCJ: "Cameco", NEE: "NextEra", BE: "Bloom Energy", CAT: "Caterpillar",
  FSLR: "First Solar", ENPH: "Enphase", PLUG: "Plug Power", ALB: "Albemarle", XOM: "Exxon|Exxon Mobil|ExxonMobil", CVX: "Chevron", COP: "ConocoPhillips", OXY: "Occidental", SLB: "SLB|Schlumberger", HAL: "Halliburton",
  SPCX: "SpaceX", RKLB: "Rocket Lab", ASTS: "AST SpaceMobile", LUNR: "Intuitive Machines", LMT: "Lockheed Martin|Lockheed", RTX: "RTX|Raytheon", NOC: "Northrop Grumman|Northrop", GD: "General Dynamics", LHX: "L3Harris", BA: "Boeing", GE: "GE Aerospace",
  NEM: "Newmont", FCX: "Freeport-McMoRan|Freeport", AA: "Alcoa", MP: "MP Materials", NUE: "Nucor", CLF: "Cleveland-Cliffs", DE: "Deere", COIN: "Coinbase", HOOD: "Robinhood", CRCL: "Circle Internet", MSTR: "MicroStrategy",
  PYPL: "PayPal", MA: "Mastercard", SOFI: "SoFi", AFRM: "Affirm Holdings", BLK: "BlackRock", BX: "Blackstone",
  LLY: "Eli Lilly|Lilly", NVO: "Novo Nordisk", PFE: "Pfizer", AMGN: "Amgen", JNJ: "Johnson & Johnson|J&J", MRK: "Merck", ABBV: "AbbVie", BMY: "Bristol Myers|Bristol-Myers|Bristol Myers Squibb", GILD: "Gilead", AZN: "AstraZeneca", NVS: "Novartis", SNY: "Sanofi", GSK: "GSK", VRTX: "Vertex Pharmaceuticals", REGN: "Regeneron", MRNA: "Moderna", BNTX: "BioNTech",
  MDT: "Medtronic", ISRG: "Intuitive Surgical", TMO: "Thermo Fisher", UNH: "UnitedHealth", CVS: "CVS", HUM: "Humana", HIMS: "Hims & Hers|Hims",
  SHOP: "Shopify", BABA: "Alibaba", JD: "JD.com", PDD: "PDD|Temu", CPNG: "Coupang", EBAY: "eBay", BIDU: "Baidu", RDDT: "Reddit", PINS: "Pinterest", SNAP: "Snapchat|Snap Inc", NFLX: "Netflix", DIS: "Disney", SPOT: "Spotify", CMCSA: "Comcast", RBLX: "Roblox", TTWO: "Take-Two", SONY: "Sony",
  BKNG: "Booking Holdings", ABNB: "Airbnb", EXPE: "Expedia", MAR: "Marriott", RCL: "Royal Caribbean", CCL: "Carnival Corp", DAL: "Delta Air Lines|Delta Air", UAL: "United Airlines", AAL: "American Airlines", LUV: "Southwest Airlines",
  MCD: "McDonald's|McDonald’s", SBUX: "Starbucks", CMG: "Chipotle", KO: "Coca-Cola", PEP: "PepsiCo", WMT: "Walmart", COST: "Costco", HD: "Home Depot", LOW: "Lowe's|Lowe’s", NKE: "Nike", LULU: "Lululemon", PG: "Procter & Gamble", PM: "Philip Morris",
  GME: "GameStop", AMC: "AMC Entertainment", DJT: "Trump Media", T: "AT&T", VZ: "Verizon", TMUS: "T-Mobile", NOK: "Nokia", UPS: "UPS", FDX: "FedEx", FIG: "Figma",
  // [2026-12-30] 테마를 262개로 나누며 보탠 회사
  ANT: "Anthropic", ACN: "Accenture", SAP: "SAP", ADSK: "Autodesk", DOCU: "DocuSign|Docusign", AKAM: "Akamai", RPD: "Rapid7", BB: "BlackBerry", CLBT: "Cellebrite", MSI: "Motorola Solutions", AXON: "Axon Enterprise|Axon", LAES: "SEALSQ", XNDU: "Xanadu", S: "SentinelOne", SAIL: "SailPoint", NTSK: "Netskope", CHKP: "Check Point Software", RBRK: "Rubrik", QNT: "Quantinuum", INFQ: "Infleqtion",
  HPQ: "HP Inc", WOLF: "Wolfspeed", SWKS: "Skyworks", LSCC: "Lattice Semiconductor", ON: "Onsemi|ON Semiconductor", RIVN: "Rivian", CVNA: "Carvana", RACE: "Ferrari", PCAR: "Paccar", SHEL: "Shell", BP: "BP", TTE: "TotalEnergies", DOW: "Dow Inc", RIO: "Rio Tinto", BHP: "BHP", VALE: "Vale SA", TSN: "Tyson Foods", HSY: "Hershey", KHC: "Kraft Heinz", KR: "Kroger", DASH: "DoorDash", CART: "Instacart", M: "Macy's|Macy’s", BBY: "Best Buy", LEVI: "Levi Strauss", GAP: "Gap Inc", BUD: "Anheuser-Busch|AB InBev", SKYD: "Skydance", HAS: "Hasbro", MAT: "Mattel", H: "Hyatt", Z: "Zillow",
  AXP: "American Express", COF: "Capital One", KLAR: "Klarna", BIIB: "Biogen", TEVA: "Teva", TAK: "Takeda", PHG: "Philips", HCA: "HCA Healthcare", BSX: "Boston Scientific", ABT: "Abbott", GEHC: "GE HealthCare", JOBY: "Joby Aviation|Joby", BETA: "Beta Technologies", EMBJ: "Embraer", HONA: "Honeywell Aerospace", LEU: "Centrus", TLN: "Talen Energy", UUUU: "Energy Fuels", USAR: "USA Rare Earth",
  JPM: "JPMorgan|JPMorgan Chase|JP Morgan", BAC: "Bank of America", WFC: "Wells Fargo", C: "Citigroup", GS: "Goldman Sachs|Goldman", MS: "Morgan Stanley",
};
// 한국어 기사에서 쓰는 다른 이름
const KO_ALIAS = { GOOGL: ["구글", "알파벳"], SPCX: ["스페이스X", "스페이스엑스"], LLY: ["일라이 릴리", "릴리"], META: ["메타플랫폼스"], TSM: ["대만 TSMC"], MU: ["마이크론테크놀로지"], NVO: ["노보 노디스크"], GM: ["제너럴모터스"], PANW: ["팔로알토네트웍스"], SPGI: ["S&P글로벌"], SMCI: ["슈퍼마이크로컴퓨터"], JNJ: ["존슨앤존슨"], LMT: ["록히드 마틴"] };
// 두 글자 이하 이름은 보통 낱말과 헷갈려서(비자·씨·온·빔·델…) 확실한 것만
const KO_SHORT_OK = new Set(["애플", "메타", "인텔", "퀄컴", "마벨", "보잉", "우버", "포드", "암젠", "머크", "니오", "소니", "레딧", "코닝", "혼다", "GM", "테바", "허쉬", "BHP"]);
// 세 글자 이상이라도 다른 뜻으로 더 자주 쓰이는 이름 + 한국에 상장된 회사의 미국 증서(ADR) + 쿠팡(국내 뉴스가 대부분)
const KO_SKIP = new Set(["나스닥", "토스트", "캐리어", "트레인", "제미니", "유니티", "모자이크", "에머슨", "리프트", "아폴로", "오로라", "사이퍼", "펄트", "보이저", "스털링", "카니발", "스트라이드", "어레이", "이리듐", "크로노스", "체크포인트", "스타벅스", "코스트코", "맥도날드", "쿠팡", "SK하이닉스", "KB금융", "신한지주", "우리금융", "포스코홀딩스", "한국전력", "SK텔레콤", "KT", "LG디스플레이", "그라비티", "웹툰엔터", "불리시", "나카모토", "블랙스톤 디지털인프라", "라이엇", "듀오링고", "스토리지", "인사이트", "얼라인", "플렉스", "아이콘", "아이코", "엘라스틱", "컴패스", "이볼브", "래티스", "카리스", "레모네이드", "푸르덴셜", "프락시스", "스미스필드", "메이콤", "웹텍", "코디악", "바이킹크루즈", "알레그로", "벤타스", "리전스", "필립스", "트루이스트", "로지텍", "하이맥스", "콜스", "텔로스", "뷰직스", "파파존스"]);
const LATIN_OK = new Set(["AMD", "ARM", "TSMC", "ASML", "IBM", "GM", "KLA", "RTX", "GSK", "NXP", "SLB", "HPE", "BMS", "AIG", "UPS"]);
// 투자은행: "골드만삭스, 삼성전자 목표가 상향"처럼 의견을 낸 곳으로만 나오는 일이 많아, 관련주로는 붙이지 않음
const BANKS = new Set(["GS", "MS", "JPM", "C", "BAC", "WFC", "SCHW", "BLK"]);
// 미국에 상장됐지만 미국 회사가 아닌 곳 → [해외]
const NOT_US = new Set(["TSM", "ASML", "TM", "HMC", "SONY", "BABA", "JD", "PDD", "BIDU", "NIO", "XPEV", "LI", "NTES", "BILI", "TME", "TCOM", "AZN", "GSK", "NVS", "SNY", "NVO", "BNTX", "NOK", "ERIC", "STLA", "ARM", "SHOP", "SPOT", "UMC", "ASX", "STM", "NXPI", "PONY", "WRD", "HSAI", "EH", "MT", "ARGX", "FUTU", "SE", "MELI", "NU", "SAP", "SHEL", "BP", "TTE", "RACE", "BHP", "RIO", "VALE", "TAK", "MUFG", "SMFG", "MFG", "NMR", "INFY", "WIT", "HDB", "IBN", "RDY", "TEVA", "PHG", "BUD", "DEO", "BTI", "GRAB", "PBR", "YPF", "EMBJ", "IQMX", "XNDU", "LAES", "GMAB", "ESLT", "BSP"]);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 한국어 이름 뒤에 올 수 있는 것: 조사, 숫자·기호·빈칸, 끝. "인텔리안테크"·"메타버스"가 인텔·메타로 잡히지 않게.
const JOSA = "(?=$|[^가-힣A-Za-z]|(?:은|는|이|가|을|를|의|와|과|도|에|로|서|엔|측|발|향)(?:$|[^가-힣])|에서|에게|으로|부터|까지|에도|보다)";
const KO_PATTERNS = [];
for (const s of US.values()) {
  const names = [s.n, ...(KO_ALIAS[s.t] || [])].filter((n) => {
    if (KO_SKIP.has(n)) return false;
    if (/^[A-Za-z0-9&.]+$/.test(n)) return LATIN_OK.has(n);
    return n.replace(/\s/g, "").length >= 3 || KO_SHORT_OK.has(n) || (KO_ALIAS[s.t] || []).includes(n);
  });
  for (const n of names) KO_PATTERNS.push({ t: s.t, re: new RegExp(`(?<![가-힣A-Za-z])${esc(n)}${/[가-힣]$/.test(n) ? JOSA : "(?![A-Za-z])"}`) });
}
const EN_PATTERNS = Object.entries(EN)
  .filter(([t]) => US.has(t))
  .map(([t, names]) => ({ t, re: new RegExp(`(?<![A-Za-z])(?:${names.split("|").sort((a, b) => b.length - a.length).map(esc).join("|")})(?![A-Za-z])`) }));
// 전부 대문자로 쓰는 채널(월터 블룸버그)용 — 네 글자 이상 이름만 대문자로도 찾음(Arm·Meta 같은 짧은 말은 제외)
const EN_UPPER = Object.entries(EN)
  .filter(([t]) => US.has(t))
  .map(([t, names]) => ({ t, list: names.split("|").filter((n) => n.length >= 5 || /^[A-Z&]+$/.test(n)) }))
  .filter((x) => x.list.length)
  .map(({ t, list }) => ({ t, re: new RegExp(`(?<![A-Z])(?:${list.sort((a, b) => b.length - a.length).map((n) => esc(n.toUpperCase())).join("|")})(?![A-Z])`) }));

const isHangul = (s) => /[가-힣]/.test(s);

// 글에서 미국 종목 찾기 → [{ t, n, th }] (글에 나온 순서, 은행 제외)
export function findUsStocks(text, max = 5) {
  const s = String(text || "");
  if (!s) return [];
  const hits = new Map();
  const add = (t, at) => {
    if (US.has(t) && !BANKS.has(t) && (!hits.has(t) || hits.get(t) > at)) hits.set(t, at);
  };
  for (const m of s.matchAll(/\$([A-Z]{1,5})\b/g)) add(m[1], m.index);
  for (const m of s.matchAll(/\((?:NASDAQ|NYSE|나스닥|뉴욕)\s*[:：]?\s*([A-Z]{1,5})\)/gi)) add(m[1].toUpperCase(), m.index);
  const letters = s.match(/[A-Za-z]/g) || [];
  const upper = letters.length > 12 && letters.filter((c) => c < "a").length / letters.length > 0.8;
  for (const { t, re } of isHangul(s) ? [...KO_PATTERNS, ...EN_PATTERNS] : upper ? EN_UPPER : EN_PATTERNS) {
    const m = re.exec(s);
    if (m) add(t, m.index);
  }
  return [...hits.entries()].sort((a, b) => a[1] - b[1]).slice(0, max).map(([t]) => { const u = US.get(t); return { t, n: u.n, th: u.th }; });
}

const US_HEAD = /^(?:美|미국|미\s|뉴욕증시|뉴욕\s?연은|나스닥|다우|S&P|연준|Fed\b|FED\b|FOMC|트럼프|백악관|월가|월스트리트)/i;
const OV_HEAD = /^(?:中|日|英|獨|佛|印|臺|대만|중국|일본|유럽|EU|ECB|영국|독일|프랑스|러시아|우크라이나|이란|이스라엘|사우디|인도|베트남|호주|캐나다|OPEC|화웨이|BYD|CATL|도요타|소프트뱅크|폭스콘)/;
export const US_MACRO = /\b(?:Fed|FOMC|Federal Reserve|CPI|PCE|payrolls?|jobless claims|inflation|tariffs?|export controls?|chip curbs?|government shutdown|OPEC|crude oil|oil prices|Treasury yields?|rate (?:cut|hike)s?|chip (?:bill|ban|export)s?|AI chips|chip-export|chipmaking gear|trade truce|rare earths?)\b/i;

// "[미국]"·"[해외]"·"" — krNames: 이 속보에 붙은 한국 종목 이름들. 제목에 한국 회사가 나오면 국내 뉴스로 봅니다.
export function regionOf(title, { krNames = [] } = {}) {
  const t = String(title || "").replace(/^\s*(\[[^\]]{1,12}\]\s*)+/, "").replace(/^["'“‘「\s]+/, "").trim();
  if (!t) return "";
  // [2026-12-31] ① 미국·해외 회사가 주어면(예: "엔비디아, 삼성전자 HBM 승인") 국내 종목이 같이 나와도 해외 뉴스
  const first = findUsStocks(t, 1)[0];
  if (first) {
    const names = [US.get(first.t).n, ...(KO_ALIAS[first.t] || []), ...(EN[first.t] || "").split("|").filter(Boolean)];
    if (names.some((n) => t.startsWith(n))) return NOT_US.has(first.t) ? "해외" : "미국";
  }
  // ② "美 수출통제법 발효…삼성전자 불확실성"처럼 국내 종목이 "…" 뒤(영향)에 나오면 해외 뉴스,
  //    "미국 FDA, 셀트리온 신약 승인"처럼 앞부분에 나오면 국내 종목이 주인공이라 표시하지 않음
  const main = t.split(/…|\.{3}/)[0];
  if (krNames.some((n) => n && n.length >= 2 && main.includes(n))) return "";
  if (US_HEAD.test(t)) return "미국";
  if (OV_HEAD.test(t)) return "해외";
  return "";
}
export const regionOfTicker = (t) => (NOT_US.has(t) ? "해외" : "미국");

// 이미 말머리가 있으면 그대로, 없으면 맨 앞에 붙임
export const withRegion = (title, region) => (region && !/^\s*\[(?:미국|해외)\]/.test(title) ? `[${region}] ${title}` : title);

// 이 미국 종목들과 이어지는 한국 종목 후보(테마마다 앞에서 6개, 전부 24개까지) — AI가 여기서만 고름
export function krCandidates(tickers) {
  const out = [];
  const seen = new Set();
  const themes = [...new Set(tickers.flatMap((t) => (US.get(t)?.kr || []).slice(0, 3)))].slice(0, 5);
  for (const th of themes) {
    let n = 0;
    for (const r of krThemeRows) {
      if (r.theme !== th || seen.has(r.code)) continue;
      seen.add(r.code);
      out.push({ code: r.code, name: r.name, market: r.market, theme: th });
      if (++n >= 6 || out.length >= 24) break;
    }
  }
  return out.slice(0, 24);
}
