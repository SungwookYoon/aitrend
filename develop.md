# AITrend — AI 유튜브 트렌드 큐레이터

> 안될공학, 코드깍는노인 같은 AI 관련 유튜브 채널 영상을 모아서 자동으로 요약·정리하고, 보고서로 출력하는 노션 스타일 웹 서비스.

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|---|---|
| 제품명 | AITrend |
| 목적 | AI/개발 유튜브 채널의 최신 영상을 한곳에서 추적하고, 자막 기반으로 핵심 내용을 자동 요약. 학습/리서치용 보고서를 출력. |
| 타겟 사용자 | AI 트렌드를 빠르게 따라잡고 싶은 개발자/기획자/연구자 |
| 차별점 | 채널 단위가 아닌 **주제·키워드 단위 트렌드 추출**, 여러 영상을 묶은 **보고서 출력** |
| UI 컨셉 | 노션 스타일 — 화이트 배경, 미니멀, 세리프 헤더, 부드러운 그리드. 모든 아이콘 SVG. |

### 1.1 주요 채널 (사전 등록)
- 안될공학 (Engineer-TV)
- 코드깍는노인
- 노마드 코더 (선택)
- AI 충격 (선택)
- 사용자 직접 추가 가능

### 1.2 채널 선정 기준

채널은 **자동 후보 발굴(점수화) + 수동 화이트리스트** 의 합집합으로 결정.

#### 필수 조건 (하나라도 미달 시 제외)
- 한국어 자막(자동 생성 포함) 보유 — 요약 가능해야 의미 있음
- 영상 길이 ≥ 60초 (쇼츠 단독 채널 제외)
- 카테고리: Science & Technology / Education / Howto & Style 중 하나
- 블랙리스트 미해당 (광고·클릭베이트 위주 채널 수동 차단)

#### 점수 모델 (0~1로 정규화 후 가중합)

| 시그널 | 가중치 | 설명 |
|---|---|---|
| `subs_score = log10(subs)/6` | 0.20 | 5만 ↑부터 의미 있는 가산. log scale로 메가채널 편중 완화 |
| `view_velocity_7d` | 0.25 | 최근 7일 업로드 영상의 평균 조회수 / 구독자 수 — 단순 절대치보다 채널 규모 대비 활성도 |
| `trending_keyword_match` | 0.25 | 영상 제목·설명의 핫 키워드(GPT-5/Claude 4.x/Agent 등) 매칭 비율 |
| `engagement_rate` | 0.15 | (좋아요+댓글)/조회수 — 단순 노출 대비 진짜 관심도 |
| `upload_recency` | 0.10 | 최근 30일 업로드 N개 이상 (휴면 채널 페널티) |
| `external_buzz` | 0.05 | HN/Reddit/X 언급량 (선택, 가능 시) |

`final_score = Σ(가중치 × 정규화값)` → 상위 N개를 후보 풀로.

#### 보너스 트랙 (구독자 적어도 hot한 채널 포착)
`trending_keyword_match ≥ 0.9` 이면 다른 점수 무시하고 **자동 후보 진입** — 신생 채널/핫 이슈 영상이 묻히지 않게.

#### 사용자 화이트리스트
사용자가 직접 추가한 채널은 점수와 무관하게 **항상 포함** (최우선).

#### 데이터 소스
- 구독자/조회수: YouTube Data API v3 (`channels.list`, `videos.list`)
- 트렌딩 키워드: 자체 키워드 빈도 + (선택) Google Trends RSS
- External buzz: (v2 확장) HN Algolia API, Reddit JSON API

> 점수 계산은 백엔드 `services/channelScorer.ts`에서 일배치(daily cron)로 갱신.

---

## 2. 기능 정의

### 2.1 기능 요구사항 (FR)

| ID | 기능 | 우선순위 | 설명 |
|---|---|---|---|
| FR-001 | 채널 목록 관리 | P0 | 사전 등록 채널 + 사용자 추가/삭제 |
| FR-002 | 영상 목록 조회 | P0 | 채널별 최신 영상 N개 (썸네일/제목/업로드일/길이) |
| FR-003 | 영상 임베드 재생 | P0 | YouTube IFrame Player로 인페이지 재생 |
| FR-004 | 자막 추출 | P0 | YouTube 자막(한국어 우선, 없으면 자동생성) → 텍스트 |
| FR-005 | AI 요약 생성 | P0 | Claude API로 핵심 요점 5~10개 + 한 줄 요약 + 키워드 |
| FR-006 | 키워드 트렌드 | P1 | 전체 영상에서 추출된 키워드 빈도 → 워드클라우드/리스트 |
| FR-007 | 검색·필터 | P1 | 채널/기간/키워드로 영상 필터링 |
| FR-008 | 즐겨찾기 | P1 | 영상 핀 고정 (보고서 후보) |
| FR-009 | 보고서 생성 | P0 | 선택한 영상 묶음을 Markdown/PDF로 출력 (제목/요약/키워드/링크) |
| FR-010 | 요약 캐싱 | P0 | 동일 영상 재요약 방지 (DB 저장) |
| FR-011 | 다크/라이트 토글 | P2 | (선택) 기본은 라이트 |
| FR-012 | 웹툰 요약 이미지 | P0 | 보고서에 영상별 1~4컷 웹툰 컷 자동 생성·삽입 (Kie API / Flux Kontext) |
| FR-013 | 채널 자동 후보 발굴 | P1 | §1.2 점수 모델로 후보 채널 일배치 산출 |
| FR-014 | 트렌드 대시보드 | P0 | 주간/월간 키워드 추이, 채널별 점유율, 핫 토픽 — Claude로 의미 기반 클러스터링 |
| FR-015 | 학습 체크리스트 | P0 | 영상 단위 "이해/실습/완료" 3단계 체크 + 자동 생성된 학습 항목(요약 bullet 기반) |
| FR-016 | 다국어 (i18n) | P0 | 브라우저 언어 자동 감지(`navigator.language`) → ko/en/ja, 수동 토글 가능 |

### 2.2 비기능 요구사항 (NFR)

- **성능**: 영상 목록 < 1s, 요약 생성 < 30s (스트리밍 표시)
- **비용**: 요약 결과 캐싱 필수. 자막 토큰 8K 초과 시 청크 분할
- **확장성**: 채널 추가는 설정 파일/DB 변경만으로 가능
- **보안**: API 키는 백엔드 `.env`에만, 프론트 노출 금지
- **접근성**: 키보드 탐색 가능, 색 대비 WCAG AA

---

## 3. 시스템 아키텍처

```mermaid
flowchart LR
    User[사용자 브라우저]
    FE[Frontend<br/>Vite + React + TS<br/>Tailwind]
    BE[Backend<br/>Express + TS]
    DB[(SQLite<br/>channels, videos,<br/>summaries, reports)]
    YT[YouTube Data API v3]
    TRX[youtube-transcript]
    CL[Claude API<br/>claude-sonnet-4-6]
    KIE[Kie API<br/>flux-kontext-pro]

    User <--> FE
    FE <--> |REST /api/*| BE
    BE --> YT
    BE --> TRX
    BE --> CL
    BE --> KIE
    BE <--> DB
```

### 3.1 폴더 구조

```
aitrend/
├── develop.md                    # 본 문서
├── README.md
├── package.json                  # workspaces (frontend, backend)
├── .env.example
├── frontend/
│   ├── index.html
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/client.ts
│       ├── components/
│       │   ├── Sidebar.tsx
│       │   ├── ChannelList.tsx
│       │   ├── VideoCard.tsx
│       │   ├── VideoDetail.tsx
│       │   ├── SummaryPanel.tsx
│       │   ├── ReportBuilder.tsx
│       │   └── icons/             # SVG 아이콘 컴포넌트
│       ├── pages/
│       │   ├── Home.tsx
│       │   ├── Channel.tsx
│       │   ├── Video.tsx
│       │   ├── Trends.tsx
│       │   └── Report.tsx
│       ├── store/                 # zustand
│       ├── i18n/
│       │   ├── index.ts           # i18next init + browser language detect
│       │   └── locales/
│       │       ├── ko.json
│       │       ├── en.json
│       │       └── ja.json
│       └── styles/index.css
└── backend/
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.ts               # express bootstrap
        ├── routes/
        │   ├── channels.ts
        │   ├── videos.ts
        │   ├── summary.ts
        │   └── report.ts
        ├── services/
        │   ├── youtube.ts         # YouTube API
        │   ├── transcript.ts      # 자막 추출
        │   ├── claude.ts          # 요약
        │   ├── kie.ts             # Kie API (웹툰 이미지)
        │   ├── channelScorer.ts   # 채널 점수화 (§1.2)
        │   └── report.ts          # MD/PDF 생성 (웹툰 컷 삽입 포함)
        ├── db/
        │   ├── schema.sql
        │   └── index.ts           # better-sqlite3
        └── config.ts
```

---

## 4. UML

### 4.1 Use Case

```mermaid
flowchart TB
    User((사용자))
    UC1[채널 둘러보기]
    UC2[영상 시청]
    UC3[요약 생성/조회]
    UC4[키워드 트렌드 보기]
    UC5[즐겨찾기]
    UC6[보고서 생성]
    UC7[채널 추가]

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6
    User --> UC7
    UC3 -.포함.-> UC2
    UC6 -.포함.-> UC5
```

### 4.2 Sequence — 영상 요약 생성

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant FE as Frontend
    participant BE as Backend
    participant DB as SQLite
    participant TX as Transcript
    participant CL as Claude API

    U->>FE: 영상 카드 클릭
    FE->>BE: GET /api/videos/:id/summary
    BE->>DB: SELECT summary WHERE video_id=?
    alt 캐시 히트
        DB-->>BE: summary
        BE-->>FE: 200 {summary}
    else 캐시 미스
        BE->>TX: fetchTranscript(videoId)
        TX-->>BE: text
        BE->>CL: messages.create({system, user:text})
        CL-->>BE: summary JSON
        BE->>DB: INSERT summary
        BE-->>FE: 200 {summary}
    end
    FE-->>U: 요약 패널 표시
```

### 4.3 Sequence — 보고서 출력 (웹툰 컷 포함)

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant FE as Frontend
    participant BE as Backend
    participant DB as SQLite
    participant CL as Claude API
    participant KIE as Kie API

    U->>FE: 보고서 빌더에서 영상 선택, 옵션(웹툰 ON), "PDF 출력" 클릭
    FE->>BE: POST /api/report {title, videoIds, format:"pdf", webtoon:true, panels:2}
    BE->>DB: SELECT videos+summaries WHERE id IN (...)
    loop 영상마다 (캐시 미스 시만)
        BE->>CL: 요약 → 웹툰 장면 프롬프트(영문) 생성
        CL-->>BE: scene prompts
        BE->>KIE: POST /api/v1/flux/kontext/generate {prompt, aspectRatio:"4:3"}
        KIE-->>BE: 202 {taskId}
        BE->>KIE: GET status (poll until done)
        KIE-->>BE: {resultImageUrl}
        BE->>BE: 이미지 다운로드 → ./data/webtoons/{videoId}_{n}.jpg
        BE->>DB: INSERT webtoon (videoId, panelIdx, path, scenePrompt)
    end
    BE->>BE: render MD template (웹툰 컷 포함) → HTML → PDF (puppeteer)
    BE-->>FE: 200 application/pdf
    FE-->>U: 다운로드
```

### 4.4 Class (Domain Model)

```mermaid
classDiagram
    class Channel {
        +string id
        +string handle
        +string title
        +string thumbnail
        +datetime addedAt
    }
    class Video {
        +string id
        +string channelId
        +string title
        +string thumbnail
        +datetime publishedAt
        +int durationSec
        +string description
    }
    class Summary {
        +string videoId
        +string oneLine
        +string[] bullets
        +string[] keywords
        +string model
        +datetime createdAt
    }
    class Report {
        +string id
        +string title
        +string[] videoIds
        +string format  // md|pdf
        +bool   includeWebtoon
        +int    panelsPerVideo
        +datetime createdAt
    }
    class WebtoonPanel {
        +string videoId
        +int    panelIdx
        +string scenePrompt
        +string imagePath
        +string model       // flux-kontext-pro
        +datetime createdAt
    }
    Channel "1" --> "*" Video
    Video "1" --> "0..1" Summary
    Video "1" --> "*" WebtoonPanel
    Report "1" --> "*" Video
```

---

## 5. 데이터 모델 (SQLite)

```sql
CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  title TEXT NOT NULL,
  thumbnail TEXT,
  added_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE videos (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  title TEXT NOT NULL,
  thumbnail TEXT,
  published_at TEXT,
  duration_sec INTEGER,
  description TEXT,
  FOREIGN KEY(channel_id) REFERENCES channels(id)
);

CREATE TABLE summaries (
  video_id TEXT PRIMARY KEY,
  one_line TEXT,
  bullets_json TEXT,    -- JSON array
  keywords_json TEXT,   -- JSON array
  model TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  title TEXT,
  video_ids_json TEXT,
  format TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pins (
  video_id TEXT PRIMARY KEY,
  pinned_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE webtoon_panels (
  video_id TEXT NOT NULL,
  panel_idx INTEGER NOT NULL,
  scene_prompt TEXT,
  image_path TEXT NOT NULL,   -- 로컬 파일 경로 (Kie URL은 14일 만료)
  model TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (video_id, panel_idx),
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE learning_items (
  id TEXT PRIMARY KEY,                 -- uuid
  video_id TEXT NOT NULL,
  bullet_idx INTEGER,                  -- summary.bullets[idx] 매핑
  text TEXT NOT NULL,                  -- "RAG의 chunk 전략 직접 구현해보기" 등
  status TEXT DEFAULT 'todo',          -- todo | studying | done
  difficulty TEXT,                     -- easy | medium | hard (Claude 추정)
  est_minutes INTEGER,                 -- Claude 추정 학습 시간
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE trend_topics (
  id TEXT PRIMARY KEY,                 -- 주제 클러스터 ID
  label TEXT NOT NULL,                 -- "Reasoning Models", "RAG", "Agent" 등
  description TEXT,
  week_start TEXT,                     -- YYYY-MM-DD (주간 단위)
  video_ids_json TEXT,                 -- 이 토픽에 묶인 영상들
  momentum REAL,                       -- 전주 대비 증가율
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE channel_scores (
  channel_id TEXT PRIMARY KEY,
  subs_score REAL,
  view_velocity_7d REAL,
  trending_keyword_match REAL,
  engagement_rate REAL,
  upload_recency REAL,
  external_buzz REAL,
  final_score REAL,
  computed_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(channel_id) REFERENCES channels(id)
);
```

---

## 6. API 명세

| Method | Path | 설명 | Body / Query |
|---|---|---|---|
| GET | /api/channels | 채널 목록 | — |
| POST | /api/channels | 채널 추가 | `{handle}` |
| DELETE | /api/channels/:id | 채널 삭제 | — |
| GET | /api/channels/:id/videos | 채널 영상 목록 | `?limit=20` |
| GET | /api/videos | 전체 영상 (정렬: 최신) | `?q=&channelId=&limit=` |
| GET | /api/videos/:id | 영상 메타 | — |
| GET | /api/videos/:id/summary | 요약 조회 (없으면 생성) | — |
| POST | /api/videos/:id/refresh-summary | 강제 재요약 | — |
| GET | /api/keywords/trending | 키워드 빈도 | `?days=14` |
| GET | /api/pins | 즐겨찾기 목록 | — |
| POST | /api/pins | 핀 추가 | `{videoId}` |
| DELETE | /api/pins/:videoId | 핀 해제 | — |
| POST | /api/report | 보고서 생성/다운로드 | `{title, videoIds, format:"md"\|"pdf", includeWebtoon, panelsPerVideo}` |
| POST | /api/videos/:id/webtoon | 웹툰 컷 생성 (재사용) | `{panels?:1\|2\|4, style?:"webtoon"\|"manga"\|"sketch"}` |
| GET | /api/videos/:id/webtoon | 생성된 컷 목록 | — |
| POST | /api/channels/discover | 점수 모델로 후보 채널 발굴 | `{topN?:20, keywords?:[]}` |
| GET | /api/trends | 주간 트렌드 대시보드 데이터 | `?week=YYYY-MM-DD` |
| POST | /api/trends/refresh | Claude 기반 토픽 클러스터 재계산 | `{week?:YYYY-MM-DD}` |
| GET | /api/videos/:id/learning | 영상의 학습 체크리스트 조회 | — |
| POST | /api/videos/:id/learning | 학습 항목 자동 생성(Claude) | — |
| PATCH | /api/learning/:itemId | 학습 항목 상태 변경 | `{status:"todo"\|"studying"\|"done"}` |
| GET | /api/learning/progress | 전체 학습 진행률 (사용자 단위) | — |

### 6.1 응답 예시 — `/api/videos/:id/summary`

```json
{
  "videoId": "abc123",
  "oneLine": "GPT-5는 멀티모달 추론이 향상되었고 가격이 30% 인하되었다.",
  "bullets": [
    "OpenAI가 GPT-5 발표 — 추론 모드 기본 탑재",
    "토큰 단가 기존 대비 30% 인하",
    "..."
  ],
  "keywords": ["GPT-5", "OpenAI", "추론", "가격인하"],
  "model": "claude-sonnet-4-6",
  "cached": true
}
```

---

## 7. 와이어프레임

### 7.1 메인 (Home) — 노션 스타일

```
┌─────────────────────────────────────────────────────────────────┐
│ [○ AITrend]   AI 유튜브 트렌드                       [+ 채널]    │  ← 헤더 (얇은 보더)
├──────────┬──────────────────────────────────────────────────────┤
│          │                                                       │
│ 📺 채널   │  최근 영상                          [🔍 검색] [필터]  │
│  · 안될공학│  ┌─────────┐ ┌─────────┐ ┌─────────┐               │
│  · 코드깍 │  │ 썸네일  │ │ 썸네일  │ │ 썸네일  │               │
│  · 노마드 │  │ 제목    │ │ 제목    │ │ 제목    │               │
│  + 추가   │  │ 채널·날짜│ │ 채널·날짜│ │ 채널·날짜│              │
│          │  └─────────┘ └─────────┘ └─────────┘               │
│ 🔖 핀    │  ┌─────────┐ ┌─────────┐ ┌─────────┐               │
│  (3)     │  │  ...    │ │  ...    │ │  ...    │               │
│          │  └─────────┘ └─────────┘ └─────────┘               │
│ 🏷️ 트렌드 │                                                      │
│  GPT-5 12│  ─────────────────────────────────────────────       │
│  RAG    8│   🏷️ 이번주 키워드                                    │
│  Agent  6│   #GPT-5  #RAG  #Agent  #LangChain  #Claude4         │
│          │                                                       │
│ 📄 보고서 │                                                      │
└──────────┴──────────────────────────────────────────────────────┘
```

### 7.2 영상 상세 — 좌(플레이어) / 우(요약 패널)

```
┌─────────────────────────────────────────────────────────────────┐
│ ← 뒤로       영상 제목                           [📌 핀] [📄 보고서]│
├─────────────────────────────────────────┬───────────────────────┤
│                                          │  요약                  │
│                                          │  ─────                │
│                                          │  💡 한줄              │
│         [YouTube IFrame Player]          │  GPT-5 발표 핵심       │
│                                          │                       │
│                                          │  📋 핵심 요점          │
│                                          │  • 추론 모드 탑재      │
│                                          │  • 가격 30% 인하       │
│                                          │  • ...                │
│                                          │                       │
│  설명 (접기/펴기)                         │  🏷️ 키워드             │
│  ...                                     │  GPT-5 OpenAI 추론    │
│                                          │                       │
│                                          │  [🔄 다시 요약]        │
└─────────────────────────────────────────┴───────────────────────┘
```

### 7.3 보고서 빌더

```
┌─────────────────────────────────────────────────────────────────┐
│ 보고서 만들기                                          [✕ 닫기]  │
├─────────────────────────────────────────────────────────────────┤
│ 제목: [ 2026 4월 4주차 AI 트렌드 정리                       ]    │
│                                                                 │
│ 포함할 영상  ────────────────────────────────────────────       │
│  [✓] GPT-5 발표 정리           — 안될공학   2026-04-25         │
│  [✓] RAG 최신 동향             — 코드깍는   2026-04-22         │
│  [ ] Claude 4.6 사용기         — 노마드     2026-04-20         │
│  [✓] AI 에이전트 만들기        — 코드깍는   2026-04-18         │
│                                                                 │
│ 옵션 ────────────────────────────────────────────────────       │
│  [✓] 🎨 웹툰 컷 삽입 (Kie API)    영상당  ( 1 ● 2  ○ 4 ) 컷    │
│       스타일: ( ● ) Korean Webtoon  ( ○ ) Manga  ( ○ ) Sketch  │
│                                                                 │
│ 포맷:  ( ● ) Markdown   ( ○ ) PDF                               │
│                                                                 │
│ 미리보기 ─────────────────────────────────────────────          │
│  [컷1: GPT-5 발표 장면]  [컷2: 추론 모드 시연]                   │
│                                                                 │
│                            [ 미리보기 ]   [ 다운로드 ]           │
└─────────────────────────────────────────────────────────────────┘
```

#### 보고서 출력물 레이아웃 (PDF/MD)

```
# {보고서 제목}                                  생성일: 2026-04-29

## 이번주 키워드
#GPT-5  #RAG  #Claude4  #Agent  ...

---

## 1. {영상 제목} — 안될공학
🔗 https://youtube.com/watch?v=...   📅 2026-04-25   ⏱ 14:32

  [웹툰 컷 1]   [웹툰 컷 2]      ← Kie 생성 이미지

> 💡 GPT-5 발표 핵심: 추론 기본 탑재, 가격 30% 인하

- 추론 모드(reasoning) 기본 탑재로 별도 모델 분기 불필요
- 토큰 단가 30% 인하 + 멀티모달 입력 향상
- ...

🏷️ GPT-5  OpenAI  추론  가격인하

---

## 2. {다음 영상} ...
```

### 7.4 트렌드 대시보드 (`/trends`)

```
┌─────────────────────────────────────────────────────────────────┐
│ 📈 이번 주 AI 트렌드           2026-04-27 ~ 2026-05-03   [재계산]│
├─────────────────────────────────────────────────────────────────┤
│  TOP 토픽 (Claude 클러스터링)                                    │
│  ┌──────────────────────┐ ┌──────────────────────┐              │
│  │ 🔥 Reasoning Models  │ │ 🔥 RAG 최적화          │              │
│  │ momentum +210%       │ │ momentum +85%         │              │
│  │ 영상 8개  채널 5개   │ │ 영상 5개  채널 4개    │              │
│  │ #GPT-5 #o4 #Claude4  │ │ #chunking #hybrid     │              │
│  └──────────────────────┘ └──────────────────────┘              │
│                                                                 │
│  키워드 추이 (4주)  ─────────────────────────────────           │
│   GPT-5    ▁▁▃█████                                             │
│   RAG      ▃▃▃▃▅▆▇                                              │
│   Agent    ▂▂▃▃▄▄▄                                              │
│                                                                 │
│  채널 점유율  ──────────────────────────────────────            │
│   안될공학 ████████ 32%                                         │
│   코드깍   ██████   24%                                         │
│   ...                                                           │
└─────────────────────────────────────────────────────────────────┘
```

### 7.5 학습 체크리스트 (영상 상세 우측 패널 하단)

```
┌────────────────────────────────────┐
│ 📚 학습 체크리스트                  │
├────────────────────────────────────┤
│ [✓] RAG 기본 개념 이해              │
│     난이도 easy · 15분  · ✓ done    │
│ [○] LangChain으로 chunking 구현     │
│     medium · 45분 · 📖 studying     │
│ [ ] Hybrid search 직접 실험         │
│     hard · 90분 · todo              │
│                                    │
│ 진행률 ████░░░░░  1/3              │
│                                    │
│              [+ 항목 자동 생성]      │
└────────────────────────────────────┘
```

### 7.6 디자인 토큰 (노션 스타일)

| 토큰 | 값 |
|---|---|
| 배경 | `#FFFFFF` |
| 텍스트 | `#37352F` |
| 보조 텍스트 | `#787774` |
| 보더 | `#EBECED` |
| 호버 | `#F7F6F3` |
| 액센트 | `#2E7CD8` (링크/버튼) |
| 폰트 | system-ui, "Pretendard", sans-serif |
| 라운드 | 6px (카드), 4px (버튼) |
| 그림자 | `0 1px 2px rgba(15,15,15,0.06)` |

### 7.7 SVG 아이콘 셋
모든 아이콘은 `frontend/src/components/icons/` 에 React 컴포넌트로 인라인 SVG. lucide-react 스타일(스트로크 1.5, 24x24).
- `Home`, `Video`, `Channel`, `Pin`, `Tag`, `Report`, `Search`, `Filter`, `Plus`, `Refresh`, `Download`, `ArrowLeft`, `Close`, `TrendUp`, `BookOpen`, `Check`, `Globe`, `Webtoon`

---

## 8. 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| FE 빌드 | Vite | 빠른 HMR |
| FE 프레임워크 | React + TS | 표준 |
| 스타일 | TailwindCSS | 노션 스타일 빠르게 |
| FE 상태 | zustand | 가볍고 직관적 |
| 라우팅 | react-router-dom | — |
| i18n | react-i18next + i18next-browser-languagedetector | 브라우저 언어 자동 감지, JSON 사전 |
| 차트 | recharts (트렌드 추이) | 가볍고 SVG 출력이라 노션 톤과 어울림 |
| BE | Node.js + Express + TS | 친숙, YouTube/Claude SDK 풍부 |
| DB | better-sqlite3 | 임베디드, 동기 API |
| YouTube | googleapis (`youtube` v3) | 공식 |
| 자막 | youtube-transcript | 한국어 자막 지원 |
| LLM | @anthropic-ai/sdk (Claude Sonnet 4.6) | 가격/성능 균형, 프롬프트 캐싱 |
| 이미지 | Kie API (`flux-kontext-pro`) via `axios` | 웹툰/만화 스타일 프롬프트로 컷 생성, 가격 저렴 |
| PDF | markdown-it + puppeteer | MD → HTML(이미지 포함) → PDF |
| 스케줄 | node-cron | 채널 점수화 일배치 |

---

## 9. AI 요약 프롬프트 설계

### System
> 당신은 한국어 AI 유튜브 콘텐츠 큐레이터다. 자막에서 잡담·인사·광고를 걸러내고 정보 가치 있는 부분만 뽑는다. 결과는 반드시 JSON.

### User Template
```
다음은 유튜브 영상 자막이다. 아래 JSON 스키마로 응답하라.

영상 제목: {{title}}
채널: {{channel}}

자막:
{{transcript}}

스키마:
{
  "oneLine": "1문장 핵심 요약 (한국어)",
  "bullets": ["핵심 포인트 5~10개 (한국어, 각 1~2문장)"],
  "keywords": ["대표 키워드 3~8개 (영문/한글 혼용 OK)"]
}
```

### 캐시·청크 전략
- 동일 `videoId` → DB에서 즉시 반환
- 자막 > 8K 토큰 → 균등 분할 → 부분 요약 → 재요약 (map-reduce)
- 프롬프트 캐싱 활성화 (system 블록)

### 9.1 학습 체크리스트 자동 생성 (Claude)

요약 bullets에서 "행동 가능한 학습 항목"을 도출.

#### Prompt
```
다음 영상 요약 bullets에서 학습자가 직접 해볼 만한 액션 항목을 뽑아라.
각 항목에 난이도(easy/medium/hard)와 예상 학습 시간(분)을 추정.
JSON 응답:
{
  "items": [
    {"text":"...","difficulty":"medium","estMinutes":45}
  ]
}
입력 bullets: {{bullets}}
```

규칙:
- 단순 "이해/암기"는 easy, "구현/실험"은 medium~hard
- 한 영상당 3~6개로 제한
- 한국어 출력 (i18n 키만 영어, 콘텐츠는 한국어)

### 9.2 트렌드 토픽 클러스터링 (Claude)

주간 단위로 모든 영상의 키워드·요약을 입력 → 의미 기반 묶음.

#### Prompt
```
지난 1주간 다음 N개 영상의 (제목, 키워드, oneLine) 데이터를 기반으로
의미 기반 토픽 클러스터를 만들어라. 각 토픽에 라벨, 한 줄 설명,
포함 영상 ID 배열, 전주 대비 momentum(0~3)을 추정.
JSON 응답:
{
  "topics": [
    {"label":"Reasoning Models","desc":"...","videoIds":["..."],"momentum":2.1}
  ]
}
```

- 결과는 `trend_topics` 테이블에 저장
- `/api/trends/refresh` 엔드포인트로 수동/스케줄 트리거 (주 1회 cron)

### 9.3 웹툰 장면 프롬프트 (Claude → Kie)

요약 bullets → 영문 시각 묘사 프롬프트로 변환 (Kie는 영어 프롬프트가 안정적).

#### Prompt
```
다음 한국어 요약 bullets에서 가장 시각적으로 표현하기 좋은 N개 장면을 골라
영문 이미지 프롬프트로 변환하라. 각 프롬프트는 다음 스타일 prefix를 포함:
"korean webtoon style, clean line art, soft pastel colors, single panel, "
JSON: {"scenes":[{"bulletIdx":0,"prompt":"korean webtoon style, ..., a developer looking at GPT-5 release notes on a screen with surprised expression, ..."}]}
```

→ 각 prompt를 Kie `flux-kontext-pro`에 비동기 호출 → 컷 생성 → 로컬 저장.

---

## 10. 개발 파이프라인 (체크리스트)

### Phase 0 — 기획 ✅
- [x] 기능 정의
- [x] UML/와이어프레임/API 명세
- [x] 데이터 모델

### Phase 1 — 스캐폴딩
- [ ] 루트 `package.json` (workspaces)
- [ ] frontend Vite + Tailwind 초기화
- [ ] backend Express + TS 초기화
- [ ] `.env.example` 작성

### Phase 2 — 백엔드 코어
- [ ] SQLite 스키마 + 시드 (사전 등록 채널 3개)
- [ ] `/api/channels` CRUD + `/api/channels/discover` (점수 모델)
- [ ] `/api/videos` (YouTube API 연동)
- [ ] `/api/videos/:id/summary` (자막+Claude, 캐시)
- [ ] `/api/videos/:id/learning` (학습 체크리스트 자동 생성)
- [ ] `/api/learning/:itemId` PATCH (상태 변경)
- [ ] `/api/trends`, `/api/trends/refresh` (Claude 클러스터링)
- [ ] `/api/keywords/trending`
- [ ] `/api/pins`
- [ ] `/api/report` (웹툰 컷 포함)

### Phase 3 — 프론트엔드
- [ ] 라우팅 + 레이아웃 (사이드바 + 메인)
- [ ] i18n 초기화 (react-i18next + LanguageDetector, ko/en/ja 사전)
- [ ] 헤더 언어 토글
- [ ] SVG 아이콘 컴포넌트
- [ ] Home (영상 그리드 + 키워드)
- [ ] Channel 페이지
- [ ] Video 상세 (Player + Summary + 학습 체크리스트)
- [ ] Trends 페이지 (TOP 토픽 카드, 키워드 추이 차트, 채널 점유율)
- [ ] Report 빌더 모달 (웹툰 옵션 포함)

### Phase 4 — 보고서 + 웹툰
- [ ] MD 템플릿
- [ ] Kie API 클라이언트 (`services/kie.ts`) — 비동기 taskId 폴링
- [ ] Claude로 자막→웹툰 장면 프롬프트(영문) 변환
- [ ] 영상별 N컷 생성·로컬 저장·DB 기록
- [ ] HTML 템플릿(이미지 임베드) → PDF (puppeteer)
- [ ] 다운로드 트리거

### Phase 5 — 마감
- [ ] README (실행/배포)
- [ ] 데모 데이터 시드
- [ ] 빌드/실행 테스트

---

## 11. 환경 변수

```env
# .env (backend)
PORT=4000
YOUTUBE_API_KEY=AIza...
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-6
KIE_API_KEY=
KIE_BASE_URL=https://api.kie.ai
KIE_MODEL=flux-kontext-pro
DB_PATH=./data/aitrend.db
WEBTOON_DIR=./data/webtoons
```

> ⚠️ API 키가 없을 때는 백엔드가 **모의 데이터(mock)** 모드로 동작 — 사전 시드된 영상/요약/플레이스홀더 컷을 반환해 UI 검증 가능.

---

## 12. 마일스톤

| 단계 | 산출물 | 완료 기준 |
|---|---|---|
| M1 | 스캐폴딩 + 모의 데이터로 UI 동작 | `npm run dev` 시 노션 스타일 홈에서 영상 카드 보임 |
| M2 | YouTube/Claude 실 연동 | 실 영상의 자막→요약 흐름 동작 |
| M3 | 보고서 출력 + 웹툰 | Kie API로 영상별 컷 생성 → MD/PDF 임베드 |
| M4 | 트렌드/학습/i18n | 트렌드 대시보드, 학습 체크리스트, ko/en/ja 자동 감지 |
| M5 | 폴리싱 | 검색/필터/핀/채널 자동 후보 발굴 |

---

## 12.1 i18n (다국어)

### 전략
- **react-i18next + i18next-browser-languagedetector** 조합
- 브라우저 `navigator.language` 자동 감지 → `localStorage`에 저장 → 사용자 토글 가능 (헤더 우상단 🌐 아이콘)
- 지원 언어: **한국어(ko, default fallback) / 영어(en) / 일본어(ja)**
- 사전(JSON)은 키 기준으로 영어 표기:
  ```json
  // frontend/src/i18n/locales/ko.json
  {
    "nav.home": "홈",
    "nav.trends": "트렌드",
    "nav.report": "보고서",
    "video.summary": "요약",
    "video.learning": "학습 체크리스트",
    "report.includeWebtoon": "웹툰 컷 삽입"
  }
  ```
- 모든 UI 텍스트는 `t('nav.home')` 형태로 호출 — 하드코딩 한국어 금지

### 콘텐츠 vs UI 분리
- **UI 라벨/메뉴**: i18n 사전으로 다국어 (ko/en/ja)
- **콘텐츠(요약/학습항목/트렌드 라벨)**: Claude가 한국어로 생성한 결과를 그대로 표시
  - v2 확장 시: `Accept-Language` 헤더로 백엔드가 Claude에게 다른 언어로 요약 요청 가능
  - 현재 MVP는 콘텐츠 한국어 고정, UI만 다국어

### 감지 우선순위
1. `localStorage.i18nextLng` (사용자가 토글한 적이 있으면)
2. `navigator.languages[0]`
3. `navigator.language`
4. fallback `ko`

### 헤더 토글 UI
```
[🌐 ▾]  →  ┌────────┐
            │ 🇰🇷 한국어│
            │ 🇺🇸 English│
            │ 🇯🇵 日本語 │
            └────────┘
```

---

## 13. 향후 확장 (Out of Scope, v2+)
- 사용자 계정/로그인
- 영상 시청 진행률 동기화
- RSS 구독 알림
- 채널 카테고리(머신러닝/LLM/툴/뉴스)
- 한국어 외 언어 자막 자동 번역
- 다크 모드
