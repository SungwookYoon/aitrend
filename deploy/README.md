# Deploy AITrend to Google Cloud Compute Engine

기존 GCP 프로젝트(`aitrend`)에 단일 VM으로 배포합니다. 약 30분 소요.

## 0. 사전 준비

- 코드를 GitHub(또는 다른 git 호스팅)에 푸시합니다. VM이 git clone 합니다.
- 도메인 (예: `aitrend.example.com`) — A 레코드를 곧 만들 VM 외부 IP로 가리킵니다.
- API 키 준비: Anthropic, Kie (선택), Google OAuth Client ID

## 1. 외부 정적 IP 예약 (선택, 권장)

```
GCP Console → VPC 네트워크 → IP 주소 → 외부 정적 주소 예약
- 이름: aitrend-ip
- 리전: asia-northeast3 (서울)
- 유형: 리전
```

VM에 항상 연결되어 있으면 무료. 미사용 시간당 약 ₩6.

## 2. 방화벽 규칙 (HTTP/HTTPS 허용)

기본 `default-allow-http`/`https` 태그가 있으면 사용. 없으면:

```
GCP Console → VPC → 방화벽 규칙 → 만들기
- 이름: allow-http-https
- 대상 태그: http-server, https-server
- 소스: 0.0.0.0/0
- TCP 포트: 80, 443
```

## 3. VM 생성

```
GCP Console → Compute Engine → VM 인스턴스 → 만들기
```

| 항목 | 값 |
|---|---|
| 이름 | `aitrend-vm` |
| 리전 | `asia-northeast3` (서울) |
| 영역 | `asia-northeast3-a` (또는 b/c) |
| 머신 시리즈 | E2 |
| 머신 유형 | **e2-small** (2 vCPU, 2 GB) |
| 부팅 디스크 | Ubuntu 24.04 LTS · 표준(balanced) **20 GB** |
| 네트워크 태그 | `http-server`, `https-server` |
| 외부 IP | 위에서 예약한 `aitrend-ip` 선택 |
| ID 및 API 액세스 → 액세스 범위 | "기본" 그대로 |

> 추정 비용: 서울 리전 e2-small + 20GB SSD ≈ **월 ~$14 (₩20,000)**

## 4. 도메인 DNS 설정

도메인 관리자(예: 가비아/Cloudflare)에서:

```
Type: A
Host: aitrend  (또는 @, www, etc)
Value: <VM 외부 IP>
TTL: 300
```

전파 확인: `nslookup aitrend.example.com`

## 5. SSH 접속 → 셋업

GCP 콘솔에서 VM 옆 **SSH** 버튼 클릭 → 브라우저 셸 열림.

```bash
# git/curl 정도는 Ubuntu 기본 이미지에 있음
sudo bash -c '
  export AITREND_REPO="https://github.com/<your-user>/<your-repo>.git"
  export AITREND_DOMAIN="aitrend.example.com"
  curl -fsSL "$AITREND_REPO/raw/main/deploy/setup.sh" -o /tmp/setup.sh
  bash /tmp/setup.sh
'
```

또는 코드를 이미 클론한 상태라면:

```bash
git clone https://github.com/<user>/<repo>.git /tmp/aitrend
cd /tmp/aitrend
sudo AITREND_REPO="$PWD" AITREND_DOMAIN="aitrend.example.com" \
  bash deploy/setup.sh
```

`setup.sh`가 자동으로 처리하는 것:
- Node 22 + git + Python + yt-dlp + Chromium + Caddy 설치
- `aitrend` 시스템 사용자 생성 + 코드 clone
- npm install + production build (frontend dist + backend dist)
- Puppeteer를 시스템 Chromium으로 설정 (~150MB 절감)
- systemd 서비스 등록 (자동 재시작)
- Caddy 리버스 프록시 + Let's Encrypt 자동 HTTPS

## 6. 환경변수 채우기

```bash
sudo cp /opt/aitrend/deploy/.env.production.example /opt/aitrend/.env.production
sudo nano /opt/aitrend/.env.production
# ANTHROPIC_API_KEY, GOOGLE_CLIENT_ID, ADMIN_EMAIL, SESSION_SECRET 등 채우기
sudo chown aitrend:aitrend /opt/aitrend/.env.production
sudo chmod 600 /opt/aitrend/.env.production

# Frontend는 빌드 시점에 환경변수가 박히므로, VITE_* 값을 바꿨다면 재빌드 필요
sudo -u aitrend bash -c 'cd /opt/aitrend && npm run build --workspace frontend'

sudo systemctl restart aitrend
```

## 7. 동작 확인

```bash
curl https://aitrend.example.com/api/health
# {"ok":true,"mock":{"youtube":false,"claude":false,"kie":...},"model":...}

# 실시간 로그
journalctl -u aitrend -f
journalctl -u caddy -f
```

## 8. 업데이트 (코드 변경 시)

```bash
sudo bash /opt/aitrend/deploy/setup.sh
# git pull + npm install + build + systemd restart 자동 수행
```

또는 수동:

```bash
sudo -u aitrend git -C /opt/aitrend pull
sudo -u aitrend bash -c 'cd /opt/aitrend && npm install && npm run build'
sudo systemctl restart aitrend
```

## 9. 백업

SQLite 단일 파일 + 웹툰 디렉토리 백업:

```bash
# 일일 백업 (cron)
sudo crontab -e
# 매일 새벽 3시 → Cloud Storage 버킷
# 0 3 * * * tar czf - /opt/aitrend/backend/data | gsutil cp - gs://aitrend-backups/$(date +\%F).tar.gz
```

## 비용 정리 (서울 리전, 2026년 4월 기준)

| 항목 | 단가 | 월 |
|---|---|---|
| e2-small VM (24/7) | ~$0.018/시간 | **~$13** |
| balanced disk 20GB | $0.10/GB·월 | $2 |
| 외부 정적 IP (사용 중) | $0 | $0 |
| egress (1GB DAU 기준) | $0.12/GB · 월 30GB | ~$3.6 |
| **합계** | | **약 ₩25,000~30,000/월** |

GCP 신규 가입 ₩300,000 무료 크레딧이 있으면 약 **10개월 무료**.

## 트러블슈팅

| 증상 | 해결 |
|---|---|
| Caddy가 cert 발급 실패 | DNS A 레코드가 VM IP를 가리키는지 확인. 80/443 방화벽 열려있는지. `journalctl -u caddy` |
| `aitrend.service` 시작 실패 | `journalctl -u aitrend -n 100`. 보통 환경변수 누락 |
| PDF 생성 504 | `chromium` 설치되어 있는지 (`which chromium`). 없으면 `apt install -y chromium-browser` |
| yt-dlp 자막 추출 안 됨 | `yt-dlp -U` 로 업그레이드 (cron으로 주 1회 자동화 권장) |
| 메모리 부족 | e2-small (2GB) → e2-medium (4GB) 업그레이드. VM 정지 후 머신 유형 변경 후 시작 |

## Cloud Run 옵션 (참고)

영구 디스크 없이 stateless로 가려면 → SQLite를 Cloud SQL(Postgres)로, 파일 저장소를 Cloud Storage로 분리. 작업량 큼. 본 가이드에선 다루지 않음.
