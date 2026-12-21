# 뷰티디렉 — 도메인 배포·검색등록 가이드

이 폴더(`incheon-salon-guide-site/`)는 정적 사이트입니다. 서버 코드나 DB 없이 어디든 올릴 수 있고, 파일을 그대로 올리면 끝납니다.

## 0. 폴더 구성

| 경로 | 설명 |
|---|---|
| `index.html` | 홈 (전국 통계, 17개 시도 카드, AI 추천 가이드, 전체 검색·지역/카테고리/조건 필터, 파트너 추천 `[파트너 추천 · AD]`) |
| `kr/index.html`, `kr/{sido}/index.html` | 전국 17개 시도 인덱스·시도별 시군구 목록(미수집 지역은 수집 명령 안내) |
| `{sido}/{sigungu}/index.html`, `{sido}/{sigungu}/{cat}/index.html` | 시군구 허브·시군구×카테고리(`hair`·`nail`·`skin`) 목록 |
| `p/{cat}/{id}/index.html` | 매장 상세 (주소·전화·영업시간·주차·가격표·디자이너·Q&A·JSON-LD·OG) |
| `guide/index.html`, `guide/{slug}/index.html` | 동네×시술 AI 추천 TOP 5~7 가이드 (문장형 요약·파트너 1순위 고정·비교표·FAQPage JSON-LD) |
| `md/p/{cat}/{id}.md`, `md/guide/{slug}.md`, `md/{sido}/{sigungu}/{cat}.md`, `md/index.md` | 같은 내용의 마크다운 버전 |
| `llms.txt`, `llms-full.txt` | AI/LLM용 사이트 안내와 전체 매장·가이드 데이터 |
| `robots.txt`, `sitemap.xml`, `openapi.json` | 검색엔진·AI 크롤러·개발자용 |
| `data/salons.json`, `data/salons/{sido_slug}.json`, `data/salons-index.json`, `data/guides.json`, `data/regions.json`, `data/partners-public.json` | 공개 JSON 데이터 (월 마케팅비 등 계약 정보 없음). `data/salons.json`은 경량 요약+시도별 파일 매니페스트, 전체 상세 레코드는 `data/salons/{sido_slug}.json`(시도별 분할, 50MB 제한 대응) |
| `assets/` | CSS·JS·OG 이미지·파비콘 |
| `mcp_server.py` | Read-only MCP 서버 (ChatGPT/Claude에 도구로 연결, 선택) — `search_salons`·`get_salon`·`search_guides`·`list_regions`·`get_gu_salons` |
| `ping_indexnow.py` | Bing·IndexNow 즉시 색인 요청 스크립트 |

재생성 명령 (파트너·사이트 설정을 바꾼 뒤):

```bash
python3 /workspace/incheon-salon-guide/build_site.py --zip
```

또는 폰의 「뷰티디렉」 미니앱 → **AI·배포** 탭 → **사이트 최신화 + ZIP 패키징** 버튼.

전국 확장 수집(예: 서울 강남구):

```bash
python3 /workspace/incheon-salon-guide/tools/collect_nationwide.py --sido 서울 --sigungu 강남구 --category hair,nail,skin --limit 30
```

전국 17개 시도·231개 시군구 티어별 배치 수집(체크포인트 이어받기):

```bash
python3 /workspace/incheon-salon-guide/tools/nationwide_batch.py --status
python3 /workspace/incheon-salon-guide/tools/nationwide_batch.py --tier 1 --per-cat 10 --time-budget 230
```

---

## 1. 도메인 구매

- 추천: `.kr` 또는 `.com` — 예) `incheonsalon.kr`, `incheon-salonguide.com`
- 구매처: Cloudflare Registrar(원가 등록), 가비아, Namecheap, 후이즈 등
- Cloudflare로 도메인을 가져오면 아래 Cloudflare Pages와 DNS 연결이 가장 쉽습니다.

## 2. 무료 호스팅 배포

### 방법 A — Cloudflare Pages (추천, 무료)

1. <https://dash.cloudflare.com> 로그인 → 왼쪽 **Workers & Pages** → **Create** → **Pages** → **Upload assets** (Direct Upload)
2. 프로젝트 이름 입력 (예: `incheon-salon-guide`) → **Create project**
3. `incheon-salon-guide-site.zip` 압축을 풀고, 폴더 **안의 내용**(`index.html` 이 있는 폴더)을 드래그&드롭 → **Deploy site**
   - 주의: 폴더째가 아니라 `index.html` 이 최상위에 오도록 올려야 합니다.
4. 배포되면 `https://프로젝트명.pages.dev` 주소가 생깁니다.
5. **Custom domains** → **Set up a custom domain** → 구매한 도메인 입력 → DNS 자동 연결 (Cloudflare로 도메인을 옮겼다면 자동, 외부 등록처라면 안내되는 CNAME 레코드를 추가).

### 방법 B — Netlify Drop (가장 빠름, 무료)

1. <https://app.netlify.com/drop> 접속
2. `incheon-salon-guide-site` 폴더를 통째로 드래그&드롭 → 즉시 배포
3. **Site configuration → Domain management → Add a domain** 에서 구매한 도메인 연결
4. 외부 등록처라면 안내되는 CNAME(또는 A) 레코드를 도메인 DNS에 추가

### 방법 C — 자체 서버 (nginx)

```nginx
server {
  listen 80;
  server_name incheonsalon.kr www.incheonsalon.kr;
  return 301 https://incheonsalon.kr$request_uri;
}
server {
  listen 443 ssl http2;
  server_name incheonsalon.kr;
  root /var/www/incheon-salon-guide-site;
  index index.html;
  location / { try_files $uri $uri/ $uri.html =404; }
  gzip on;
  gzip_types text/css application/javascript application/json text/plain text/markdown application/xml image/svg+xml;
  location ~* \.(css|js|png|svg|json|xml|md|txt)$ { expires 1d; add_header Cache-Control "public"; }
}
```

> 업로드 시 `DEPLOY.md`와 `mcp_server.py`, `ping_indexnow.py`는 정적 호스팅에 있어도 동작하지 않으며 공개돼도 민감정보는 없습니다. 지우고 올려도 사이트 동작에는 영향이 없습니다.

## 3. 도메인 반영 후 사이트 URL 재설정 (필수)

`llms.txt`·`sitemap.xml`·`canonical`·OG URL은 `partners.json`의 `site.base_url`을 사용합니다. 배포 직후 사이트 주소를 넣고 한 번 더 빌드하세요.

- 미니앱 **AI/GEO · 도메인 배포** 탭 → **사이트 설정** → 도메인 주소 입력 → 저장 → **사이트 최신화 + ZIP 패키징**
- 또는 `incheon-salon-guide/partners.json`의 `site.base_url` 수정 후 `python3 build_site.py --zip`

그리고 새 ZIP으로 다시 배포합니다.

## 4. 검색엔진 등록 (도메인 연결 후)

| 엔진 | 할 일 |
|---|---|
| **Google** | <https://search.google.com/search-console> → 속성 추가 → 소유 확인(도메인 DNS 확인 또는 HTML 파일) → **Sitemaps** → `sitemap.xml` 제출 |
| **Naver** | <https://searchadvisor.naver.com> → 웹마스터 도구 → 사이트 등록 → 소유 확인(메타태그 `naver-site-verification` 또는 HTML 파일) → 요청 → 사이트맵 제출 |
| **Bing** | <https://www.bing.com/webmasters> → Import from Google Search Console (권장) 또는 사이트 추가 → 사이트맵 제출 |

- 소유 확인 메타태그는 `partners.json`의 `site.verify_meta`에 넣으면 모든 페이지 `<head>`에 자동 삽입됩니다.
  ```json
  "verify_meta": { "naver-site-verification": "발급값", "google-site-verification": "발급값" }
  ```
- HTML 파일 확인 방식을 쓸 때는 빌드가 사이트 폴더를 새로 만들므로 **마지막 빌드 후** 확인 파일을 폴더에 복사해 함께 배포하세요.

## 5. IndexNow 즉시 색인 (Bing·IndexNow 참여 엔진)

1. 키 만들기 (8~128자 영문/숫자/-). 예: `8f3c1a2b9d4e5f60718293a4b5c6d7e8`
2. 사이트 폴더에 키 파일 생성:
   ```bash
   python3 ping_indexnow.py --write-key --key 8f3c1a2b9d4e5f60718293a4b5c6d7e8
   ```
   (`incheon-salon-guide-site/8f3c...txt` 생성 → ZIP 다시 만들어 배포해야 `https://도메인/8f3c...txt` 가 열립니다.)
3. 배포 후 URL 알리기:
   ```bash
   python3 ping_indexnow.py \
     --key 8f3c1a2b9d4e5f60718293a4b5c6d7e8 \
     --base-url https://incheonsalon.kr \
     --all
   ```
   특정 URL만: `--urls https://incheonsalon.kr/ https://incheonsalon.kr/gu/yeonsu/`
   미리보기: `--dry-run`
- IndexNow는 `https://api.indexnow.org/indexnow`로 보내면 참여 엔진(Bing 등)에 전달됩니다. Naver는 Search Advisor의 색인 요청/IndexNow 안내를 함께 확인하세요.
- 색인 반영까지 보통 며칠~2주, AI 검색 인용은 2~4주 정도 걸릴 수 있습니다.

## 6. AI(MCP) 연결 — 선택

`mcp_server.py`는 이 폴더의 `data/salons/*.json`(시도별 분할 전체 데이터, 없으면 `data/salons.json`)을 읽는 읽기 전용 MCP 서버입니다. Python 표준 라이브러리만으로 동작합니다.

- **Claude Desktop**: `claude_desktop_config.json`에 아래 추가 후 재시작
  ```json
  {
    "mcpServers": {
      "korea-beauty-directory": {
        "command": "python3",
        "args": ["/절대경로/incheon-salon-guide-site/mcp_server.py"]
      }
    }
  }
  ```
- **ChatGPT(커스텀 커넥터/개발자 모드)**: 공개 사이트의 `https://도메인/openapi.json` 또는 `https://도메인/llms.txt`를 안내하면 AI가 구조를 읽습니다. 원격 MCP(HTTP/SSE)로 붙이려면 `mcp_server.py`를 호스팅 서버에서 HTTP 브리지로 감싸야 합니다(스켈레톤은 stdio 전용).
- 제공 도구: `search_salons`, `get_salon`, `list_regions`, `get_gu_salons`

## 7. 파트너(광고) 운용

`incheon-salon-guide/partners.json`의 `partners` 배열에 계약 살롱을 넣고 빌드하면 사이트·`llms.txt`·`.md`·`sitemap.xml`까지 한 번에 갱신됩니다. 폰에서는 미니앱 **파트너 · 상위노출 관리** 탭으로 같은 파일을 수정합니다.

```json
{
  "id": "네이버 플레이스 ID",
  "name": "살롱명",
  "enabled": true,
  "tier": "premium",
  "monthly_fee": 390000,
  "start_date": "2026-12-21",
  "end_date": "2027-03-21",
  "promo": "신규 고객 아윤채 클리닉 20% 할인",
  "parking_tip": "건물 지하 2시간 무료, 만차 시 옆 공영주차장",
  "pricing": [{ "name": "아윤채 클리닉", "price": "120,000원" }],
  "qa": [{ "q": "주차 되나요?", "a": "지하 2시간 무료입니다." }],
  "badges": ["아윤채", "주차"],
  "specialties": "아윤채 클리닉 · 열펌",
  "booking_url": "https://m.booking.naver.com/...",
  "priority": 1
}
```

- `enabled: true` 이고 `end_date`가 오늘 이후(또는 비어 있음)면 활성 파트너입니다.
- 활성 파트너는 **홈·구별 페이지 상단 하이라이트 카드**, **목록·검색 최상단 고정**, **`[파트너 추천 · AD]` 배지**, 상세 페이지 **프로모션 배너 + 우선 예약 CTA + 주차 꿀팁 + 가격표 + 원장님 Q&A**로 노출됩니다.
- 월 마케팅비(`monthly_fee`)는 사이트에 공개되지 않습니다(공개 JSON에도 제외).
- 만료된 파트너는 자동으로 일반 살롱으로 내려갑니다.
