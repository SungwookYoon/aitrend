# AITrend

> AI 유튜브 트렌드 큐레이터 — 안될공학·코드깍는노인 등 AI 채널 영상을 자동 요약하고, 학습 체크리스트 + 트렌드 대시보드 + 웹툰 보고서로 정리.

전체 기획은 [develop.md](./develop.md) 참고.

## 빠른 시작

### 1. 의존성 설치 (workspaces)

```bash
npm install
```

### 2. (선택) 환경변수

`.env.example`을 `backend/.env`로 복사하고 키를 채우세요. **키가 없어도 mock 모드로 모든 기능이 동작**합니다.

```bash
cp .env.example backend/.env
```

| 변수 | 용도 | 미설정 시 |
|---|---|---|
| `YOUTUBE_API_KEY` | 채널·영상 메타 수집 | 시드된 mock 영상만 표시 |
| `ANTHROPIC_API_KEY` | Claude 요약 / 학습항목 / 트렌드 클러스터링 / 웹툰 프롬프트 | mock 결과 반환 |
| `KIE_API_KEY` | 웹툰 컷 이미지 생성 (Flux Kontext) | SVG 플레이스홀더 컷 |

### 3. 개발 서버 실행

```bash
npm run dev
```

- Backend: http://localhost:4100 (Express + node:sqlite)
- Frontend: http://localhost:5173 (Vite + React)

프론트는 `/api/*`를 백엔드로 프록시합니다.

### 4. 빌드 / 운영 실행

```bash
npm run build
npm run start
```

## 주요 화면

| 경로 | 설명 |
|---|---|
| `/` | 홈 — 영상 그리드 + 주간 키워드 |
| `/trends` | 트렌드 대시보드 (TOP 토픽, 키워드 추이, 채널 점유율) |
| `/video/:id` | 영상 상세 (플레이어 + 요약 패널 + 학습 체크리스트) |
| `/report` | 보고서 빌더 (영상 선택, 웹툰 옵션, MD/PDF 출력) |
| `/pins` | 핀 고정한 영상 |
| `/channel/:id` | 채널별 영상 |

## 후원 (Tip Jar)

사이드바에 후원 버튼이 노출됩니다. 사용자의 UI 언어에 따라 결제 수단이 자동 분기:

| UI 언어 | 우선 노출 | 폴백 |
|---|---|---|
| ko | KakaoPay | BMC |
| en, ja, 그 외 | BMC | KakaoPay |

`frontend/.env.local` 설정:
```env
VITE_BMC_USERNAME=your-bmc-username
VITE_KAKAOPAY_URL=https://qr.kakaopay.com/...
```

KakaoPay 송금 URL은 카카오페이 앱 → 송금 → 송금 링크에서 발급. 사업자 등록 없이 개인 계좌로 받을 수 있습니다. 둘 다 비워두면 위젯이 자동 숨김.

## Google SSO 활성화

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → "OAuth 2.0 클라이언트 ID" 생성 (Web)
2. **Authorized JavaScript origins**: `http://localhost:5173`(개발) + 운영 도메인
3. 발급된 Client ID를 환경변수에:
   - `frontend/.env.local`: `VITE_GOOGLE_CLIENT_ID=...apps.googleusercontent.com`
   - `backend/.env`: `GOOGLE_CLIENT_ID=...apps.googleusercontent.com` (ID 토큰 audience 검증용)
4. 세션 시크릿 (운영용 강력 권장):
   ```env
   SESSION_SECRET=$(openssl rand -hex 32)
   SESSION_DAYS=14
   ```
5. **관리자 지정** — 환경변수에 admin 이메일 등록:
   ```env
   ADMIN_EMAIL=you@example.com
   ```
   - 그 이메일로 가입(Google SSO 또는 이메일/비밀번호 회원가입)하는 계정이 자동으로 `is_admin=1`로 지정됩니다.
   - 이미 가입한 사용자라도 다음 로그인 시 admin 플래그가 자동 갱신되므로, 환경변수만 설정해도 즉시 admin이 됩니다.
   - 관리자 권한이 부여되면 Video 페이지에 "에디터 노트 편집"과 "웹툰 생성" 권한이 활성화됩니다.

> **별도 admin ID/비밀번호는 없습니다.** 일반 사용자와 동일한 회원가입 흐름을 거치고, 환경변수로 지정한 이메일 계정만 admin 플래그를 받습니다.

키가 비어있으면 사이드바의 "Sign in" 버튼이 숨겨집니다. 비로그인 사용자는 학습 진도가 본인 디바이스에만 저장(localStorage 대용으로 user_id NULL 행)되며, 로그인 후엔 user_id로 격리되어 디바이스 간 동기화됩니다.

## Google AdSense 활성화

1. [Google AdSense](https://www.google.com/adsense/) 가입 후 사이트 승인
2. `frontend/.env.example` → `frontend/.env.local` 복사 후 publisher id 입력:
   ```env
   VITE_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX
   ```
3. 광고 단위(ad unit) 4개 만들고 각 slot id를 환경변수에 매핑:
   ```env
   VITE_ADSENSE_SLOT_HOME=...
   VITE_ADSENSE_SLOT_VIDEO=...
   VITE_ADSENSE_SLOT_CHANNEL=...
   VITE_ADSENSE_SLOT_TRENDS=...
   ```
4. 운영 도메인의 `/ads.txt` 가 [public/ads.txt](frontend/public/ads.txt) 로 응답되는지 확인하고 publisher id 치환
5. `npm run build` → 배포

키가 비어있을 때는 광고 자리에 dev placeholder 박스가 표시되어 레이아웃이 깨지지 않습니다.
광고 표시 위치: 홈(Hero 아래), 영상 상세(본문 끝), 채널(헤더 아래), 트렌드(페이지 끝).

## 다국어 (i18n)

브라우저 언어를 자동 감지해 `ko / en / ja` 중 하나로 시작합니다. 헤더 우상단 🌐 버튼으로 수동 전환 가능. 사전 파일은 [`frontend/src/i18n/locales/`](frontend/src/i18n/locales/).

## 디자인

노션 스타일 — 화이트 배경, 미세한 보더, 부드러운 호버. 모든 아이콘은 React 인라인 SVG (lucide 스타일, [`frontend/src/components/icons/`](frontend/src/components/icons/index.tsx)).

## 데이터

- SQLite DB: `backend/data/aitrend.db` (자동 생성, 시드 자동 적용)
- 웹툰 컷: `backend/data/webtoons/` (Kie API 결과 — 14일 만료 전 로컬에 다운로드해 영구 보관)
- 시드 데이터: 사전 등록 채널 3개(안될공학·코드깍는노인·노마드코더) + 데모 영상 6개 + 요약

## API 빠른 참조

| Method | Path | 설명 |
|---|---|---|
| GET | `/api/health` | mock 모드 상태 |
| GET | `/api/channels` | 채널 목록 |
| POST | `/api/channels` | `{handle}` |
| GET | `/api/channels/:id/videos` | 채널 영상 |
| GET | `/api/videos` | 전체 영상 (q/channelId/limit) |
| GET | `/api/videos/:id/summary` | 요약 (캐시→Claude) |
| POST | `/api/videos/:id/refresh-summary` | 강제 재요약 |
| GET | `/api/videos/:id/learning` | 학습 체크리스트 |
| POST | `/api/videos/:id/learning` | 학습 항목 자동 생성(Claude) |
| PATCH | `/api/learning/:itemId` | `{status}` 변경 |
| GET | `/api/trends` | 주간 트렌드 |
| POST | `/api/trends/refresh` | 토픽 클러스터 재계산 |
| GET | `/api/pins` / POST / DELETE | 핀 |
| POST | `/api/report` | 보고서 다운로드 (`format`: md/pdf) |
| POST | `/api/report/preview` | 보고서 마크다운 미리보기 |
| POST | `/api/webtoon/videos/:id/webtoon` | 웹툰 컷 생성 (Kie) |
| POST | `/api/channels/discover` | 채널 후보 점수화 |

## 폴더 구조

```
aitrend/
├── develop.md                    # 기획서 (요구사항/UML/와이어/파이프라인)
├── README.md
├── package.json                  # workspaces (frontend, backend)
├── frontend/                     # Vite + React + TS + Tailwind + i18n
│   └── src/
│       ├── App.tsx
│       ├── api/client.ts
│       ├── components/{Sidebar, Header, ...}
│       ├── components/icons/     # 인라인 SVG
│       ├── pages/{Home, Trends, Video, Report, Pins, Channel}
│       └── i18n/locales/{ko,en,ja}.json
└── backend/                      # Express + better-sqlite3 + Claude + Kie
    └── src/
        ├── index.ts
        ├── config.ts
        ├── db/{schema.sql, index.ts, seed.ts}
        ├── services/{claude, kie, youtube, transcript, channelScorer, report}.ts
        └── routes/{channels, videos, learning, trends, pins, report, webtoon}.ts
```

## 개발 노트

- PDF 출력은 puppeteer를 사용 — 첫 실행 시 Chromium 다운로드(~150MB)가 발생합니다.
- Kie API는 비동기 taskId 폴링 패턴 (`backend/src/services/kie.ts`).
- 자막은 `youtube-transcript`로 한국어 우선, 없으면 자동 생성 자막 fallback.
- 채널 후보 점수 모델은 [develop.md §1.2](./develop.md#12-채널-선정-기준) 참고.
