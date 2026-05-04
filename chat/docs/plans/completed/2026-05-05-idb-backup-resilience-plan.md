# v0.8.8 IDB Backup Resilience Implementation Plan

Status: implemented
Owner: local Tampermonkey workflow
Base version: `0.8.7`
Target version: `0.8.8`

## 1. 목표

IndexedDB 백업 DB 열기가 한 번 실패해도 이후 시도에서 다시 열 수 있게 만든다.

현재 known issue:
- `openBackupDb()`가 실패한 rejected promise를 `_backupDbPromise`에 계속 보관한다.
- 이 상태가 되면 브라우저/사이트 상태가 회복되어도 백업, 슬롯 조회, 복원 흐름이 계속 실패할 수 있다.

이번 패치의 목표:
- 실패한 IndexedDB open promise를 캐시에 남기지 않는다.
- 동시에 들어온 pending open 요청은 기존처럼 하나로 합친다.
- 성공한 DB 연결은 기존처럼 재사용한다.
- 테스트로 "실패 후 재시도 가능" 동작을 고정한다.

## 2. 범위

포함:
- `src/cat-tool-chat/sections/08-idb-backup.js`의 `openBackupDb()` 실패 캐시 처리 개선.
- 테스트 hook에 IDB helper 노출.
- `tools/idb-backup.tests.js`에 커밋되는 회귀 테스트 추가.
- 버전 `0.8.8` 반영 후 `npm run build`.
- `known-issues.md`, `state-data-map.md`, 필요 시 `section-reference.md` 갱신.

제외:
- IndexedDB schema version 변경.
- backup snapshot 구조 변경.
- backup slot UI 재설계.
- localStorage fallback 저장소 추가.
- 실제 TMS 라이브 복원 테스트.

## 3. 설계

`openBackupDb()`는 pending promise만 캐시한다.

동작 규칙:

1. `_backupDbPromise`가 있으면 그대로 반환한다.
2. `indexedDB`가 없으면 rejected promise를 캐시하지 않고 즉시 실패한다.
3. `indexedDB.open()`으로 만든 promise는 pending 동안 `_backupDbPromise`에 저장한다.
4. `onerror`, `onblocked`, 동기 throw 등으로 promise가 reject되면 `_backupDbPromise`를 `null`로 되돌린다.
5. `onsuccess`로 resolve되면 기존처럼 DB 연결 promise를 계속 재사용한다.

핵심은 "성공한 연결은 캐시, 실패한 연결은 재시도 가능"이다.

## 4. 수정 파일

| 파일 | 작업 |
|---|---|
| `src/cat-tool-chat/sections/08-idb-backup.js` | `openBackupDb()` 실패 시 캐시 reset |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | node test hook에 IDB helper 노출 |
| `tools/idb-backup.tests.js` | 실패 후 재시도 회귀 테스트 추가 |
| `src/cat-tool-chat/00-userscript-header.js` | userscript version `0.8.8` |
| `src/cat-tool-chat/01-iife-open.js` | ToC version `0.8.8` |
| `src/cat-tool-chat/sections/01-constants.js` | `SCRIPT_VERSION = 0.8.8` |
| `cat-tool-chat.user.js` | `npm run build` 산출물 |
| `chat/docs/known-issues.md` | IDB reject promise known issue를 해결됨으로 이동 |
| `chat/docs/state-data-map.md` | IDB 실패 캐시 재시도 규칙 보강 |
| `chat/docs/section-reference.md` | §8 IDB backup 설명에 retryable open 기록 |

## 5. TDD 절차

1. 테스트 hook에 `openBackupDb`를 노출한다.
2. `tools/idb-backup.tests.js`에 첫 테스트를 추가한다.
   - `indexedDB`가 없는 상태에서 `openBackupDb()`가 실패한다.
   - 이후 fake `indexedDB`를 주입하면 같은 API가 성공해야 한다.
   - 기존 코드에서는 첫 실패 promise가 캐시되어 두 번째 호출도 실패해야 한다.
3. 두 번째 테스트를 추가한다.
   - fake `indexedDB.open()`이 첫 호출에서 `onerror`를 낸다.
   - 두 번째 호출에서 `onsuccess`를 내면 성공해야 한다.
   - `open()` 호출 횟수가 2회인지 확인한다.
4. 테스트 실패를 확인한다.
5. `openBackupDb()`를 최소 수정한다.
6. 테스트 통과를 확인한다.

## 6. 검증

필수:

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
git status --short --branch
```

이 패치는 IndexedDB backup/restore 영역이므로 `verification-matrix.md`의 "IndexedDB backup/restore" 기준을 따른다.

## 7. 위험과 대응

| 위험 | 대응 |
|---|---|
| 성공한 DB 연결까지 매번 새로 열림 | 실패 시에만 cache reset, 성공 promise는 유지 |
| 같은 실패 promise에 여러 catch가 붙어 unhandled rejection 발생 | 내부 catch는 reset만 하고 error를 삼키며, 호출자 promise는 그대로 reject |
| 테스트 hook이 브라우저에 노출됨 | `__TMS_TEST_HOOK__` 조건 안에서만 export |
| 백업 slot 이동이 실패 시에도 증가 | 기존 `_nextBackupSlot()` 동작은 유지. 이번 패치 범위 밖 |

## 8. 완료 조건

- 실패한 IDB open 이후 재시도 테스트 2개 통과.
- `npm run verify`, `npm run test:local` 통과.
- `known-issues.md`의 해당 항목이 해결됨으로 이동.
- 배포 파일이 `npm run build` 산출물과 일치.

## 9. 구현 결과

- `openBackupDb()`는 `indexedDB` 없음, `indexedDB.open()` throw, `onerror`, `onblocked` 실패를 캐시에 남기지 않는다.
- pending open 중복 호출은 기존처럼 같은 promise를 공유한다.
- 성공한 DB 연결 promise는 기존 lazy singleton 동작대로 재사용한다.
- `tools/idb-backup.tests.js`에 실패 후 재시도 테스트 2개를 추가했다.
