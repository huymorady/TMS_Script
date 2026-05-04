# cat-tool-chat 패치 역사 노트

이 문서는 `cat-tool-chat.user.js`와 `src/cat-tool-chat/`, `chat/` 문서 허브의 커밋 흐름을 바탕으로 작성한 패치 역사 요약이다.

기준 명령:

```powershell
git log --date=short --pretty=format:"%h`t%ad`t%s" --reverse -- cat-tool-chat.user.js src/cat-tool-chat chat
```

주의:
- 이 문서는 커밋 메시지와 현재 문서 구조를 기준으로 한 개발 흐름 노트다.
- 세부 동작 검증은 각 커밋의 실제 diff와 `known-issues.md`, `section-reference.md`를 함께 확인한다.
- 버전이 없는 문서 커밋은 가까운 기능 흐름 아래에 묶어 기록한다.

---

## 한눈에 보는 흐름

| 기간 | 대표 버전 | 흐름 | 의미 |
|---|---|---|---|
| 2026-04-23 ~ 2026-04-24 | `0.2.1`, `0.3.3` | 대화형 번역과 멀티 세그먼트 기반 | 단일 채팅 도구에서 배치형 작업을 준비하는 초기 뼈대 |
| 2026-04-29 | `0.5.x` | 배치 상태, API 방어, 로그/진행률 | 장시간 배치 실행을 localStorage와 UI로 다룰 수 있게 정리 |
| 2026-04-29 | `0.6.x` | 배치-채팅-검토 연결 | 배치 결과를 채팅과 검토 탭에서 이어 쓰는 워크플로우로 확장 |
| 2026-04-29 ~ 2026-04-30 | `0.7.0` ~ `0.7.14` | 검토 UI와 워크스페이스 콘솔 | 사람이 검토, 비교, 복구, 내보내기를 반복할 수 있는 운영 화면 강화 |
| 2026-04-30 | `0.7.15` ~ `0.7.37` | 안전성 하드닝 | race, 저장 실패, import/restore, placeholder/TB 검증, debug surface를 집중 보강 |
| 2026-04-30 ~ 2026-05-01 | `0.7.38` ~ `0.7.48` | 카테고리/Phase 프롬프트 개편 | V3.1 workflow 프롬프트, 카테고리 가이드라인, Phase 슬롯 UI를 본격 도입 |
| 2026-05-04 | `0.7.49` ~ `0.7.51` | 빠른 known issue 해소와 빌드 기반 | 단일 파일이 커지기 전에 build/watch/최신성 검사 기반을 마련 |
| 2026-05-04 ~ 2026-05-05 | `0.8.0` ~ `0.8.11` | 모듈 분리와 helper 분해, 백업 복구성/API 계약/채팅·저장소 안정성 보강 | `cat-tool-chat.user.js`를 빌드 산출물로 전환하고 소스를 섹션별로 관리 |

---

## 주요 전환점

### 1. 초기 대화형 번역 도구

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.2.1` / `bc02fc6` | 2026-04-23 | `cat-tool-chat.user.js` 최초 저장. Alt+Z 기반 대화형 번역 워크플로우의 출발점 |
| `0.3.3` / `76b9ee5` | 2026-04-24 | 멀티 세그먼트 모드 추가. 이후 배치 워크플로우의 기초가 됨 |

이 시기에는 "현재 세그먼트 하나를 AI로 번역한다"는 도구에서 출발해, 여러 세그먼트를 묶어 처리하는 방향이 열렸다.

### 2. v0.5.x: 배치 실행 기반 정리

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.5.0` / `a49812e` | 2026-04-29 | 테스트 진행 중 상태의 배치 기반 |
| `0.5.3` / `a7251fd` | 2026-04-29 | 토큰 보존 검증 패턴을 다른 CAT 스크립트와 동기화 |
| `0.5.4` / `34080cf` | 2026-04-29 | `BATCH_RUNS` 보관 수 제한과 `appendBatchLog` 디바운스 |
| `0.5.5` / `823a788` | 2026-04-29 | localStorage 단일 source of truth와 `apiJson` 비-JSON 응답 방어 |
| `0.5.6` / `0650d36` | 2026-04-29 | segment watcher race와 죽은 batch status 정리 |
| `0.5.7` / `5c2313d` | 2026-04-29 | task polling 진행률을 화면에 표시 |
| `0.5.8` / `2bc3660` | 2026-04-29 | 출력 규칙 강화와 chat result sanitizer 추가 |
| `0.5.9` / `cc7df16` | 2026-04-29 | `string_notes` 배치 조회 chunk 처리로 URL 길이 방어 |

이 시기는 배치 실행이 실제로 오래 돌아갈 때 필요한 기본 체력을 다진 구간이다. 상태 저장, API 실패 분기, 진행률, 검증 패턴이 이때 모였다.

### 3. v0.6.x: 배치와 검토, 채팅의 연결

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.6.0` / `6bc72af` | 2026-04-29 | 배치 결과를 채팅으로 가져오고, 검토에서 채팅으로 이동하며, 적용 기록을 남기는 통합 workflow |
| `0.6.1` / `0b6dd84` | 2026-04-29 | DOM 누락 refine 중단, drift 상태 보강, 적용 요약 집계 |
| `0.6.2` / `fce56b5` | 2026-04-29 | review action UI 정리와 최종 후보 inline edit, override 저장 |
| `0.6.3` / `a8c7700` | 2026-04-29 | review row 정렬과 action column 폭 조정 |
| `0.6.4` / `7e7160f` | 2026-04-29 | Phase 4+5 no-op revision을 keep으로 처리 |
| `0.6.5` / `10651aa` | 2026-04-29 | review filter/sort, diff highlight, edited-only bulk apply, override rerun guard |
| `0.6.6` / `4a3f255` | 2026-04-29 | orphan override GC, warn-only validation, chat seed 정보 강화, pure function unit test |
| `0.6.7` / `ed5d2ee` | 2026-04-29 | run 비교 모드, JSON/CSV export, 로그 검색/다운로드, 디자인 토큰화 |
| `0.6.8` / `806768c` | 2026-04-29 | 일괄 입력 실패 ID chip, 실패만 보기, 행 스크롤/하이라이트 |
| `0.6.9` / `d63c7f8` 외 hotfix | 2026-04-29 | 배치 패널 가시성, 사이드바 폭, 상태 한글화, 여백 정리 |
| `0.6.10` / `3c318a0` | 2026-04-29 | B4/C2/E1/F1 audit 묶음 |

여기서 도구의 성격이 크게 바뀌었다. 단순 호출 도구가 아니라 "배치 실행 → 검토 → 필요 시 채팅 보정 → 최종 적용" 흐름을 가진 작업대가 됐다.

### 4. v0.7.0 ~ v0.7.14: 검토 UI와 워크스페이스 운영화

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.7.0` / `9fd6ef7` | 2026-04-29 | B4 재설계와 주요 UX 보강 |
| `0.7.1` / `d82e42f` | 2026-04-29 | running label, busy spinner, history toggle 순서 수정 |
| `0.7.2` / `0eb0e78` | 2026-04-29 | history panel 통합, 비교 select 제거, 상태 줄바꿈 |
| `0.7.3` / `ac36ffe` | 2026-04-29 | 검토 요약 chip과 history 동작 컬럼 정리 |
| `0.7.4` / `ef62c7e` | 2026-04-29 | 결과 검토 toolbar 4단계 정리 |
| `0.7.5` / `2f09454` | 2026-04-29 | 검토 표 키보드 단축키, confirm modal 통합, 로그 레벨 가드 |
| `0.7.6` / `b32ef8e`, `5fe2bfe` | 2026-04-29 | compact mode, edit modal, responsive toolbar, UI 회귀 테스트와 compact toggle fix |
| `0.7.7` / `8681d8a` | 2026-04-29 | schema guard, XSS sweep, API masking, IDB ring backup, chunked review render |
| `0.7.8` / `0106449` | 2026-04-29 | chat ↔ override 연결, workspace export, runId tag jump, dangling GC |
| `0.7.9` / `6e97fc4` | 2026-04-29 | 세션 관리 탭을 워크스페이스 콘솔로 확장 |
| `0.7.10` / `91cf240` | 2026-04-29 | Run GC prune, export matrix, import diff/preview, 활성 버튼 정렬 |
| `0.7.11` / `39ef5ae` | 2026-04-29 | Activity ring, 콘솔 로그 토글, Run→세션 역점프, factory reset |
| `0.7.12` / `8c63d99` | 2026-04-29 | Run action column 정렬, Activity/Danger 시각 강조 |
| `0.7.13` / `b903ff5` | 2026-04-29 | console banner와 `SCRIPT_VERSION` 동기화 |
| `0.7.14` / `822218c` | 2026-04-29 | 워크스페이스 탭 세로 스크롤 clipping fix |

이 구간의 핵심은 운영성이다. 사용자가 여러 run, override, 세션, export/import를 직접 관리할 수 있도록 화면과 상태 관리를 확장했다.

### 5. v0.7.15 ~ v0.7.37: 코드 리뷰 기반 안전성 하드닝

| 묶음 | 대표 커밋 | 핵심 |
|---|---|---|
| 구조 표식 | `b8b9dff`, `62e0cc8`, `deac851` | 파일 상단 ToC와 §N 마커, 라인 범위 재정렬 |
| GPT 5.5 리뷰 반영 | `8cdfdc6` ~ `3d8ff62` | placeholder, TB, runId, page badge, race, restore, save 실패, parsing, API 보안 강화 |
| GPT 6 리뷰 반영 | `5de9ccb` ~ `a42cf5e` | downstream phase invalidation, import/restore 원자성, batch lock, strict textarea, fail-closed refetch/collect |
| 검증 정확도 | `101ed8b`, `67e566d` | placeholder 순서, TB multi-target, protected token 제거, import type validation |
| 동시성/저장 안전 | `f305012`, `95be84d`, `8565ee2` | snapshot fail-closed, attempt_id echo, cross-tab lease, active/refetch lock, atomic restore |

이 시기부터 패치의 목표가 "기능 추가"보다 "실패해도 잘못 저장하지 않기"로 옮겨갔다. 특히 번역 셀에 잘못 쓰는 문제, 오래된 task 결과를 믿는 문제, 복원 실패 시 부분 손실 문제를 줄이는 데 집중했다.

### 6. v0.7.38 ~ v0.7.48: V3.1 프롬프트와 카테고리 체계

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.7.38` / `4094faf`, `9909e25` | 2026-04-30 | 카테고리 가이드라인 슬롯, Phase 1+2 자동 활성화, Phase 3/4+5 주입, markup hotfix |
| `0.7.39` / `7e2c557` | 2026-04-30 | 카테고리 탭을 카드 스타일로 통일 |
| `0.7.40` / `434ad54` | 2026-04-30 | 카테고리 toolbar, 활성 토글, 통계, 펼치기/접기, summary 보강 |
| `0.7.41` / `ab9a392` | 2026-04-30 | 카테고리 open 상태 보존, 백업 매트릭스에 카테고리/프롬프트 토글 추가 |
| `0.7.42` / `5e39eb6` | 2026-04-30 | 배치 탭 prompt log 토글과 LLM 입력 본문 기록 |
| `0.7.43` / `0fa5e04` | 2026-04-30 | Phase 프롬프트 슬롯 3개 도입 |
| `0.7.44` / `df687ad` | 2026-04-30 | Phase Frame, 기본 seed, attempt_id 블록 축약 |
| `0.7.45` / `eedcc0b` | 2026-04-30 | Phase prompt preview button |
| `0.7.46` / `7c06e5f` | 2026-04-30 | chat fallback 제거, Phase 4+5 checklist 추출, category summary slim |
| `0.7.47` / `ce72efd` | 2026-05-01 | category card grid, inline expand panel, Phase token meter |
| `0.7.48` / `e9fc1d0` | 2026-05-01 | 채팅·배치 프롬프트 동기화/배지, legacy LS 키 정리 |

이 구간은 현재 프롬프트 체계의 기반이다. Phase 슬롯, 공통 Frame, 카테고리 가이드라인, token meter가 연결되면서 배치 품질 관리가 설정 패널 안으로 들어왔다.

### 7. v0.7.49 ~ v0.7.51: 분리 전 정리와 빌드 기반

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| prompt markup fix / `cc9587e` | 2026-05-04 | 설정 패널 prompt markup 깨짐 복구 |
| `0.7.49` / `ef2a92b` | 2026-05-04 | 빠른 known issue hardening |
| `0.7.50` / `d61642c` | 2026-05-04 | quick fix와 build foundation |
| `0.7.51` / `56c4b43` | 2026-05-04 | confirm과 batch id hardening |

여기서 중요한 변화는 기능보다 관리 방식이다. 단일 userscript가 너무 길어지기 시작했기 때문에, build/watch/최신성 검사 기반을 먼저 마련했다.

### 8. v0.8.0 ~ v0.8.11: 소스 분리와 helper 분해

| 버전/커밋 | 날짜 | 핵심 |
|---|---|---|
| `0.8.0` / `63f14f1` | 2026-05-04 | ToC 기준으로 userscript 원본을 `src/cat-tool-chat/sections/*.js`로 1차 분리 |
| `0.8.1` / `5b60bf4` | 2026-05-04 | 큰 섹션을 `16-modal/`, `17-handlers/`, `20-settings/` 하위 폴더로 2차 분리 |
| `0.8.2` / `d1fed44` | 2026-05-04 | batch phase runner를 검증/확인/실행/성공/실패 helper로 분해 |
| docs / `d58ae9f` | 2026-05-04 | `chat/` 작업 허브와 chat 전용 AGENTS 문서 생성 |
| `0.8.3` / `79e0d9c` | 2026-05-04 | review apply와 sidebar toggle helper 분리 |
| `0.8.4` / `1466710` | 2026-05-04 | review row click/keydown/change handler 분리 |
| `0.8.5` / `30607c3` | 2026-05-04 | settings tab과 workspace handler 분리 |
| docs / `be2fe1f`, `0795b23` | 2026-05-04 | 완료된 계획 문서 archive |
| `0.8.6` / `30b08ab` | 2026-05-04 | category guideline card/editor/toolbar handler 분리, 빠른 카드 클릭 lock |
| `0.8.7` / `8b10c8e` | 2026-05-04 | system prompt list/editor button handler 분리 |
| `0.8.8` / `93b6202` | 2026-05-05 | IDB 백업 DB open 실패 promise가 영구 캐시되지 않도록 수정하고 재시도 회귀 테스트 추가 |
| `0.8.9` / `da867fe` | 2026-05-05 | API 계약-코드 대조 후 단건 API 호출의 ID 엄격 검증 보강, 계약 문서의 실제 함수명/섹션 위치 정리 |
| `0.8.10` / `b9cabe6` | 2026-05-05 | `onSend` detached DOM guard, debug surface setting helper, 완료 계획 문서 archive |
| `0.8.11` / 이번 커밋 | 2026-05-05 | 오래된 손상 LS 격리 키 자동 정리, Activity meta copy helper, 완료 계획 문서 archive |

이 시기의 핵심은 "배포 파일은 하나, 원본은 여러 파일" 전략이다. Tampermonkey 배포 요구는 유지하면서도, 실제 작업은 작은 파일과 named helper 중심으로 바꿨다.

---

## 현재 구조 기준의 의미

현재 `cat-tool-chat.user.js`는 더 이상 직접 편집 대상이 아니다.

```text
src/cat-tool-chat/manifest.json
-> src/cat-tool-chat/00-userscript-header.js
-> src/cat-tool-chat/sections/**
-> src/cat-tool-chat/99-iife-close.js
-> npm run build
-> cat-tool-chat.user.js
```

현재 패치 방향은 아래 순서로 정리된다.

1. 기능이 늘어남.
2. 상태 저장, 검증, race 문제가 드러남.
3. 코드 리뷰 기반으로 fail-closed와 복구 흐름을 강화함.
4. V3.1 프롬프트/카테고리 구조가 들어오며 설정 패널이 커짐.
5. 단일 파일 유지가 부담이 되어 build 기반과 source split을 도입함.
6. 0.8.x에서 큰 handler를 named helper로 계속 쪼개는 중.

---

## 다음에 히스토리 갱신할 때

새 패치가 들어오면 아래 기준으로 이 문서를 갱신한다.

1. 새 커밋이 기능 추가인지, 안정성 보강인지, 구조 분리인지 먼저 분류한다.
2. 버전 커밋이면 해당 버전 표에 추가한다.
3. 문서/계획 archive 커밋이면 관련 기능 흐름 아래에 묶는다.
4. 단순 hotfix라도 나중에 원인 추적이 필요하면 별도 행으로 남긴다.
5. 새 구조가 생기면 `source-navigation.md`와 `section-reference.md`에 실제 함수 위치를 함께 반영한다.
