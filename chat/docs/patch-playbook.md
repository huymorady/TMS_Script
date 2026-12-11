# cat-tool-chat 패치 플레이북 (v0.8.21)

이 문서는 `cat-tool-chat.user.js` 패치를 진행할 때의 기본 작업 순서다.

목표:
- 원본과 배포 파일을 헷갈리지 않는다.
- 문서, 테스트, 빌드 확인을 패치 흐름 안에 넣는다.
- 완료된 작업을 나중에 추적할 수 있게 남긴다.

---

## 0. 시작 전 확인

작업 루트:

```text
C:\Users\irisd\LocalVault\AI_Work\.codex_tmp\TMS_Script_review
```

처음 확인할 문서:

1. `chat/AGENTS.md`
2. 소스 작업이면 `src/cat-tool-chat/AGENTS.md`
3. 전체 맥락은 `chat/docs/README.md`
4. 상태 변경이면 `chat/docs/state-data-map.md`
5. 검증 범위는 `chat/docs/verification-matrix.md`
6. 주석을 추가/정리하면 `chat/docs/comment-policy.md`

현재 상태 확인:

```powershell
git status --short --branch
```

중요:
- `cat-tool-chat.user.js`는 빌드 결과물이다.
- 실제 수정은 `src/cat-tool-chat/`에서 한다.
- 원본 수정 뒤 `npm run build`로 배포 파일을 갱신한다.
- 문서만 수정한 경우에는 배포 파일을 건드리지 않는다.

---

## 1. 패치 유형 정하기

먼저 변경을 아래 중 하나로 분류한다.

| 유형 | 예시 | 기본 확인 문서 |
|---|---|---|
| 문서 패치 | README, 설계 문서, 계획 문서 | `chat/docs/README.md` |
| UI 패치 | 모달 탭, 버튼, 사이드바, style | `modal-ui-map.md`, `source-navigation.md` |
| 배치 로직 패치 | Phase 실행, polling, result readback | `state-data-map.md`, `section-reference.md` |
| prompt 패치 | phase prompt, category guideline | `state-data-map.md`, `source-navigation.md` |
| 저장소 패치 | sessions, runs, overrides, backup | `state-data-map.md` |
| 구조 패치 | 파일 분리, helper 분리, manifest 변경 | `source-navigation.md`, `section-reference.md` |
| release 패치 | 버전 bump, 배포 파일 갱신 | `build-workflow.md` |

검증 범위는 [verification-matrix.md](verification-matrix.md)를 따른다.

---

## 2. 작업 계획 문서가 필요한 경우

다음 작업은 먼저 계획 문서를 만든다.

- 파일 분리 또는 모듈 재배치.
- 저장 구조 변경.
- 배치 phase 동작 변경.
- UI 구조가 여러 탭에 걸쳐 바뀌는 변경.
- 두 개 이상의 패치를 묶는 작업.

위치:

```text
chat/docs/plans/
```

완료 후 위치:

```text
chat/docs/plans/completed/
```

계획 문서에 최소로 넣을 내용:

- 목표.
- 범위.
- 수정 파일 후보.
- 검증 명령.
- 위험과 rollback 기준.
- 완료 후 문서 갱신 위치.

---

## 3. 코드 수정 흐름

### 원본 위치 찾기

빠르게 찾는 순서:

1. [source-navigation.md](source-navigation.md)
2. [section-reference.md](section-reference.md)
3. `rg "함수명" src/cat-tool-chat`
4. `rg "화면 문구|data-action|className" src/cat-tool-chat`

### 구현 원칙

- 변경 범위를 작게 잡는다.
- 새 helper는 이름만 보고 역할을 알 수 있게 만든다.
- 코드 주석은 섹션 탐색, race/backup/migration/API 계약처럼 실수하면 위험한 이유만 짧게 남긴다.
- 패치 배경, 긴 설계 이유, 함수 역할 설명은 [comment-policy.md](comment-policy.md)에 따라 문서로 옮긴다.
- 외부 이벤트 진입 함수와 내부 helper를 분리한다.
- 저장 실패를 무시하면 안 되는 경로는 boolean 반환과 rollback을 유지한다.
- 저장 구조를 바꾸면 `CURRENT_SCHEMA_VERSION` bump, `SCHEMA_MIGRATIONS` step, 구조 테스트를 함께 추가한다.
- phase label만 바꾸는 작업이어도 내부 key 호환성은 유지한다.

### 구조 변경 시 추가 규칙

새 파일을 추가하면 함께 확인한다.

- `src/cat-tool-chat/manifest.json`
- `chat/docs/source-navigation.md`
- `chat/docs/section-reference.md`
- 필요하면 `tools/source-layout.tests.js`

큰 함수 분리 후에는 문서에 helper 역할 표를 남긴다.

---

## 4. 문서 갱신 규칙

패치가 끝났을 때 아래 문서 중 영향을 받는 곳을 갱신한다.

| 변경 내용 | 갱신 후보 |
|---|---|
| 전체 흐름 변경 | `architecture-overview.md` |
| 모달 화면/버튼/탭 변경 | `modal-ui-map.md` |
| 함수 위치/역할 변경 | `source-navigation.md`, `section-reference.md` |
| 저장 구조 변경 | `state-data-map.md` |
| 검증 기준 변경 | `verification-matrix.md` |
| 반복 작업 절차 변경 | `patch-playbook.md` |
| known issue 해결 | `known-issues.md`의 해결 섹션 |
| 버전별 변경 기록 | `patch-history.md` |
| 빌드/watch 절차 변경 | `build-workflow.md` |

규칙:
- 문서가 소스보다 앞서가면 안 된다.
- 확인되지 않은 계획은 `plans/`에 둔다.
- 이미 해결된 이슈는 지우지 말고 해결 섹션에 남긴다.
- 스크립트 안에 긴 주석을 남기기보다 관련 문서에 설명을 추가한다.

---

## 5. 빌드와 검증

### 문서만 수정한 경우

```powershell
git diff --check -- chat/docs
git status --short --branch
```

### 소스 수정이 있는 경우

```powershell
npm run build
npm run verify
git diff --check
git status --short --branch
```

### 상태/배치/prompt 수정이 있는 경우

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
git status --short --branch
```

실패하면:

1. 실패 원인을 현재 변경과 관련 있는지 확인한다.
2. 관련 있으면 고친 뒤 같은 명령을 다시 실행한다.
3. 관련 없는 기존 실패라면 그대로 넘기지 말고 사용자에게 분리해서 보고한다.

---

## 6. 버전 bump 기준

버전 bump가 필요한 경우:

- userscript 동작이 바뀐다.
- UI가 바뀐다.
- 저장 구조나 phase prompt 동작이 바뀐다.
- 배포 파일을 사용자가 바로 업데이트해야 한다.

보통 함께 바꾸는 위치:

- `src/cat-tool-chat/00-userscript-header.js`
- `src/cat-tool-chat/01-iife-open.js`
- `src/cat-tool-chat/sections/01-constants.js`
- 빌드 후 `cat-tool-chat.user.js`

버전 bump가 필요 없는 경우:

- 문서만 수정.
- 계획 문서 작성.
- 이미 완료된 작업 문서 이동.

---

## 7. 커밋 전 점검

확인:

```powershell
git diff --stat
git diff --check
git status --short --branch
```

체크:
- 의도하지 않은 파일이 섞이지 않았는가?
- `cat-tool-chat.user.js`가 수정됐다면 원본 변경과 build 결과가 맞는가?
- docs-only인데 배포 파일이 바뀌지 않았는가?
- 계획 완료 문서는 `plans/completed/`로 옮겼는가?

커밋 메시지는 짧고 명확하게 쓴다.

예시:

```text
docs(chat): add state and verification guides
fix(chat): simplify batch sidebar header
refactor(chat): split batch phase helpers
```

---

## 8. 푸시와 원격 확인

원격 상태 확인:

```powershell
git fetch origin
git status --short --branch
```

push:

```powershell
git push origin main
```

원격 반영 확인:

```powershell
git rev-parse HEAD
git rev-parse origin/main
```

두 hash가 같으면 push가 반영된 상태다.

---

## 9. 완료 보고 형식

완료 보고에는 아래만 짧게 적는다.

- 바꾼 파일.
- 검증 명령과 결과.
- 커밋 hash.
- push 여부.
- 남은 후속 작업이 있으면 한 줄.

예시:

```text
문서 3개를 추가하고 README/source-navigation에서 연결했어.
검증은 git diff --check로 통과했고, 커밋 abc1234를 origin/main에 푸시했어.
```

---

## 관련 문서

- 문서 허브: [README.md](README.md)
- 소스 위치: [source-navigation.md](source-navigation.md)
- 상태 지도: [state-data-map.md](state-data-map.md)
- 검증 기준: [verification-matrix.md](verification-matrix.md)
- 빌드 흐름: [build-workflow.md](build-workflow.md)
