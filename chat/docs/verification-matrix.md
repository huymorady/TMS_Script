# cat-tool-chat 검증 매트릭스 (v0.8.39)

이 문서는 패치 종류별로 어떤 검증을 실행할지 정하는 기준표다.

목표:
- 작은 문서 수정에 무거운 검증을 매번 돌리지 않는다.
- 상태, 배치, UI, 빌드 구조 변경은 필요한 검증을 빠뜨리지 않는다.
- 검증 결과를 커밋/푸시 보고에 짧게 남길 수 있게 한다.

---

## 현재 검증 명령

`package.json` 기준:

| 명령 | 역할 |
|---|---|
| `npm run build` | `src/cat-tool-chat/` 원본을 `cat-tool-chat.user.js`로 조립 |
| `npm run build:check` | 배포 파일이 원본 빌드 결과와 같은지 확인 |
| `npm run watch` | 원본 변경을 감시하며 자동 build |
| `npm run check:syntax` | 배포 파일 `cat-tool-chat.user.js` 문법 확인 |
| `npm test` | `tools/*.tests.js` 실행 |
| `npm run test:local` | `tests/*.test.js` 실행 |
| `npm run verify` | `build:check`, `check:syntax`, `npm test`를 한 번에 실행 |

보조 명령:

```powershell
git diff --check
git status --short --branch
git diff --stat
```

---

## 패치 종류별 검증 기준

| 변경 종류 | 최소 검증 | 추가 검증 | 기준 |
|---|---|---|---|
| 문서만 수정 | `git diff --check -- chat/docs` | 링크를 추가했다면 `rg`로 대상 파일 존재 확인 | 코드 동작은 바뀌지 않는다. |
| 문서 허브/링크 수정 | `git diff --check -- chat/docs` | `rg "새문서명" chat/docs` | 문서 탐색 경로가 끊기지 않는지 본다. |
| 원본 소스 주석/함수 위치 문서화 | `npm run build`, `npm run verify` | `git diff --check` | 원본이 바뀌면 배포 파일 최신성도 확인한다. |
| userscript 동작 수정 | `npm run build`, `npm run verify` | 위험도에 따라 `npm run test:local` | 배포 파일과 문법, 구조 테스트를 함께 확인한다. |
| 빌드 스크립트/manifest 수정 | `npm run build`, `npm run build:check`, `npm test` | `npm run verify` | 조립 순서가 깨지면 배포 파일 전체가 틀어진다. |
| 파일 분리/섹션 이동 | `npm run build`, `npm run verify`, `npm test` | `tools/source-layout.tests.js` 보강 | 새 파일이 manifest와 문서에 모두 잡혔는지 본다. |
| 모달 UI/handler 수정 | `npm run build`, `npm run verify` | `npm run test:local`, 브라우저 수동 확인 | DOM selector와 이벤트 위임은 정적 테스트만으로 부족할 수 있다. |
| 배치 phase 실행 로직 | `npm run build`, `npm run verify`, `npm run test:local` | 실제 TMS 페이지에서 1페이지 smoke test | API poll/readback, TSV/JSON readback parser, 저장 상태가 함께 움직인다. |
| API retry/readback 계약 | `npm run build`, `npm run verify`, `npm run test:local` | 414/431/502/503/504 응답이나 느린 저장 반영을 재현할 수 있으면 수동 smoke | adaptive chunk와 stale-confirm은 실제 서버 지연에 민감하다. |
| 토큰/언어 검증 helper | `npm run build`, `npm run verify`, `npm run test:local` | 신규 토큰 패턴은 실제 prompt/리뷰 경고 smoke | 토큰 패턴은 placeholder, printf, rich text, BBCode 회귀가 쉽다. |
| prompt/category 로직 | `npm run build`, `npm run verify`, `npm run test:local` | prompt log ON으로 실제 prompt 확인 | 출력 품질보다 먼저 슬롯/주입/label/output contract 정합성을 확인한다. |
| workspace stats/cache/reset | `node --test tools\source-layout.tests.js`, `npm run build`, `npm run verify`, `npm run test:local` | 워크스페이스 탭 재진입, 초기화 전 백업 toast 수동 확인 | stats cache는 변경 직후 무효화/강제 갱신 지점이 핵심이다. reset은 백업 실패 시 중단되어야 한다. |
| Alt+Z hotkey policy | `node --test tools\source-layout.tests.js`, `npm run verify` | INPUT/TEXTAREA/모달 내부 포커스 수동 smoke | 정책 A/B/C가 helper와 문서에 함께 남아야 한다. |
| chat lifecycle/rendering | `node --test tools\source-layout.tests.js`, `npm run build`, `npm run verify`, `npm run test:local` | batch seed 메시지 runId tag, Show/Hide 반복, 채팅 action/adopt 수동 smoke | token/epoch, context 렌더, action snapshot은 실제 모달 전환과 watcher 타이밍 영향을 받는다. |
| localStorage 상태 구조 | `npm run build`, `npm run verify`, `npm run test:local` | export/import, backup/restore 수동 smoke | 상태 schema 변경은 복원/정리 경로까지 영향이 간다. |
| localStorage schema migration | `node --test tools\source-layout.tests.js`, `node --test tests\cat-tool-chat-pure.test.js`, `npm run verify`, `npm run test:local` | 실제 기존 LS 스냅샷이 있으면 migration 후 backup/export smoke | `CURRENT_SCHEMA_VERSION` bump와 `SCHEMA_MIGRATIONS` step 등록이 함께 필요하다. |
| IndexedDB backup/restore | `npm run build`, `npm run verify`, `npm run test:local` | 수동 backup, 부분 restore, rollback 상황 확인 | 실패 시 부분 손실이 생기면 치명적이다. |
| 리뷰 적용/textarea 주입 | `npm run build`, `npm run verify`, `npm run test:local` | 실제 TMS textarea 적용 smoke | 실제 DOM과 TMS 저장 상태가 관여한다. |
| DOM targeting / lazy review render | `npm run build`, `node --test tools\source-layout.tests.js`, `npm run verify`, `npm run test:local` | 실제 TMS에서 다른 언어 UI/좁은 모달 smoke | selector fallback과 숨은 탭 렌더 지연은 실제 DOM 구조 영향을 받는다. |
| release/version bump | `npm run build`, `npm run verify` | `git diff -- cat-tool-chat.user.js` | header, constants, 배포 파일 버전이 맞아야 한다. |
| push 전 최종 확인 | `git status --short --branch`, 필요한 테스트 | `git fetch origin`, push 후 `git rev-parse HEAD`, `git rev-parse origin/main` | 로컬과 원격 HEAD 일치를 확인한다. |

---

## 테스트 선택 규칙

### `npm run verify`를 기본으로 쓰는 경우

다음 중 하나라도 해당하면 실행한다.

- `src/cat-tool-chat/` 아래 코드가 바뀌었다.
- `cat-tool-chat.user.js`가 갱신됐다.
- `manifest.json` 또는 build 도구가 바뀌었다.
- 상태 저장, 배치 실행, prompt builder, UI handler에 손댔다.

### `npm run test:local`까지 쓰는 경우

다음 변경은 local test도 같이 본다.

- batch phase 결과 parsing/validation.
- prompt/category 주입.
- HTML/template/selector 안정성.
- pure helper 로직.
- API retry helper 또는 readback fail-closed 분기.
- token regex, CJK/Han 판정, 최종 후보 provenance helper.
- workspace stats cache, import/export, backup/restore, reset 경로.
- 기존에 local test가 보호하던 동작.

현재 local test 파일:
- `tests/cat-tool-chat-batch-tabs.test.js`
- `tests/cat-tool-chat-html.test.js`
- `tests/cat-tool-chat-pure.test.js`

### 구조 테스트를 추가하는 경우

다음 변경은 `tools/source-layout.tests.js` 보강을 고려한다.

- 큰 함수가 helper로 분리됐다.
- 새 섹션 파일이 추가됐다.
- `manifest.json` 조립 순서가 중요해졌다.
- 회귀되면 다시 찾기 어려운 구조 규칙이 생겼다.

현재 도구 테스트 파일:
- `tools/build-userscript.tests.js`
- `tools/source-layout.tests.js`

---

## 수동 확인이 필요한 경우

정적 테스트가 통과해도 아래는 브라우저에서 한 번 보는 편이 좋다.

| 영역 | 확인할 것 |
|---|---|
| 설정 UI | 시스템 프롬프트, 카테고리 가이드라인, 워크스페이스 탭이 깨지지 않는지 |
| 배치 실행 탭 | 사이드바 상단, Phase 1/2/3 버튼 label, 로그 label |
| 리뷰 탭 | 최종 후보 계산, 직접 수정, 되돌리기, 선택 적용 |
| JSON/로그 탭 | level filter, 검색, phase label 표시 |
| 워크스페이스 탭 | run 목록, override 정리, IDB slot 표시 |
| 실제 TMS 적용 | textarea 주입, 저장 readback, drift 경고 |

수동 확인 결과는 길게 쓰지 않고 아래처럼 남긴다.

```text
수동 확인: TMS 배치 탭에서 Phase 1/2/3 버튼 label과 로그 label 표시 확인.
```

---

## 자주 쓰는 검증 조합

### 문서만 수정

```powershell
git diff --check -- chat/docs
git status --short --branch
```

### 일반 소스 패치

```powershell
npm run build
npm run verify
git diff --check
git status --short --branch
```

### 상태/배치/prompt 패치

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
git status --short --branch
```

### push 확인

```powershell
git fetch origin
git push origin main
git rev-parse HEAD
git rev-parse origin/main
```

`HEAD`와 `origin/main` 값이 같으면 원격 반영이 확인된 상태다.

---

## 실패 시 기준

1. 실패한 명령을 먼저 고친다.
2. 테스트를 우회하지 않는다.
3. 문서만 바꿨는데 코드 테스트가 실패하면, 현재 작업과 관련 있는지 분리해서 보고한다.
4. 원격 push 전 실패가 남아 있으면 커밋하지 않는다.
5. 사용자가 로컬 테스트만 원한다고 한 경우, 원격/라이브 테스트는 실행하지 않고 로컬 결과만 보고한다.

---

## 관련 문서

- 빌드/watch 흐름: [build-workflow.md](build-workflow.md)
- 상태 저장소 지도: [state-data-map.md](state-data-map.md)
- 소스 위치: [source-navigation.md](source-navigation.md)
- 패치 진행 절차: [patch-playbook.md](patch-playbook.md)
