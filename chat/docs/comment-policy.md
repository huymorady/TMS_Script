# cat-tool-chat 주석 / 문서화 정책

이 문서는 `cat-tool-chat` 소스에 어떤 주석을 남기고, 어떤 설명을 문서로 옮길지 정하는 기준이다.

목표:
- 배포 스크립트 안의 주석을 줄여 실제 로직을 읽기 쉽게 한다.
- 안전상 중요한 이유와 외부 의존 계약은 코드 가까이에 남긴다.
- 패치 이력, 긴 설계 설명, 함수 역할표는 문서에서 관리한다.

---

## 기본 원칙

`cat-tool-chat.user.js`는 배포 파일이고, 실제 수정 원본은 `src/cat-tool-chat/`이다.

코드 안에는 **다음 사람이 실수하면 데이터가 오염되거나 잘못 적용될 수 있는 이유**만 짧게 남긴다. 그 외 설명은 `chat/docs/` 문서로 옮긴다.

---

## 스크립트 안에 남기는 주석

아래 주석은 코드 안에 남긴다.

| 유형 | 예시 |
|---|---|
| 섹션 탐색 | `§18`, `§19`, 모듈 ToC |
| race / stale 방어 | watcher epoch, `requestStringId` snapshot, detached DOM guard |
| 데이터 손실 방지 | backup, restore, rollback, fail-closed |
| 저장소 계약 | schema migration, localStorage key 구조, IndexedDB slot |
| 외부 의존 | TMS DOM selector, TMS API readback, textarea strict lookup |
| 보안/노출 방지 | prompt 본문 마스킹, debug surface opt-in |

좋은 예:

```js
// watcher가 await 중 세그먼트를 바꿔도 요청 시작 시점의 stringId만 적용한다.
const requestStringId = currentStringId;
```

---

## 문서로 옮기는 내용

아래 내용은 코드 주석으로 길게 쓰지 않는다.

| 내용 | 문서 위치 |
|---|---|
| 패치 배경과 버전별 변화 | `patch-history.md` |
| 함수 역할과 파일 위치 | `source-navigation.md`, `section-reference.md` |
| 큰 흐름과 상태 전이 | `architecture-overview.md`, `state-data-map.md` |
| 검증 방법 | `verification-matrix.md` |
| 반복 작업 절차 | `patch-playbook.md` |
| 해결된 이슈 | `known-issues.md` 해결 섹션 |

주석 정리 맵은 삭제하거나 줄인 주석의 현재 판단과 근거 요약을 찾는 안내 문서로 쓴다. 삭제한 주석의 정확한 원문은 git 이력에서 확인하고, 지금 기준으로 왜 줄였는지와 어떤 문서를 보면 되는지는 `comment-rationale-map.md`에 남긴다.

긴 설명이 필요하면 코드에는 짧은 경고만 남기고, 문서에 상세 설명을 쓴다.

---

## 버전 이력 주석

버전 이력 주석은 새 패치 직후의 임시 anchor로만 쓴다.

- 새 위험 가드가 들어간 직후에는 `v0.8.x` anchor를 짧게 남길 수 있다.
- 같은 내용이 `patch-history.md`와 `section-reference.md`에 들어가면 코드 주석은 줄인다.
- 오래된 `v0.7.x` 리뷰 대응 주석은 대량 삭제하지 말고, 관련 구간을 만지는 패치에서 단계적으로 정리한다.
- 단순한 "언제 추가했는지"만 말하는 주석은 문서로 옮긴다.

---

## 섹션별 정리 방식

주석 정리는 한 번에 전부 밀지 않고 섹션 단위로 진행한다.

- 1차 범위는 `§1~§8`이다.
- 오래된 버전 번호와 리뷰 대응 번호는 코드에서 제거하고, 동작 계약은 `section-reference.md`와 `patch-history.md`에 남긴다.
- 코드에는 schema migration, fail-closed, backup/restore, strict selector, placeholder/token edge case처럼 실수하면 데이터가 오염될 수 있는 이유만 남긴다.
- 이후 `§9~§21`도 같은 방식으로 별도 계획 문서를 만든 뒤 정리한다.

---

## 한국어 표현 점검

주석과 사용자에게 보이는 문구는 자연스러운 한국어를 우선한다.

| 피할 표현 | 권장 표현 |
|---|---|
| 프로프트 | 프롬프트 |
| 챕 | 칩 |
| 덼어쓰기 | 덮어쓰기 |
| 접고는 테스트 주기 용도 | 테스트/디버깅용 설정 |
| 부패당한 구조 | 손상된 구조 |
| 잘주 광쭐 | 잔여 흔적 |
| 한근 | 한 번 |
| TB 매칭 옥션 | TB 매칭 옵션 |
| caseSensitive/minLen 옥션 | caseSensitive/minLen 옵션 |
| 더팝 | 덮음, 폴백, 격리 등 정확한 동작 |
| 원소실 | 원본 손실 |
| 괄아서 | 한 번에, 모아서 |
| 워래된 | 오래된 |

새 문구를 넣은 뒤에는 아래처럼 확인한다.

```powershell
rg -n "프로프트|접고는|챕|덼어쓰기|잘주 광쭐|한근|옥션|더팝|원소실|괄아서|워래된" src\cat-tool-chat cat-tool-chat.user.js
```

---

## 패치 체크리스트

1. 코드에 긴 설명을 추가하기 전에 이 내용이 문서로 갈 수 있는지 확인한다.
2. 코드 주석은 "왜 위험한지"를 한두 줄로 남긴다.
3. 함수 역할이 바뀌면 `source-navigation.md` 또는 `section-reference.md`를 갱신한다.
4. 패치 이유와 히스토리는 `patch-history.md` 또는 계획 문서에 남긴다.
5. 한국어 오타 후보는 `rg`로 확인한다.
6. 소스 수정 후 `npm run build`와 `npm run verify`를 실행한다.
