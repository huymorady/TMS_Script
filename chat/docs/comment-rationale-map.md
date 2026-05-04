# cat-tool-chat 주석 정리 맵

이 문서는 `§1~§21` 주석 정리 후 근거 위치를 빠르게 찾기 위한 요약 맵이다. 삭제된 주석의 **원문 아카이브가 아님**이며, 원문 확인이 필요하면 git 이력을 본다.

코드에는 안전상 바로 알아야 하는 이유만 짧게 남기고, 긴 배경과 버전별 변화는 `section-reference.md`, `patch-history.md`, 완료된 계획 문서로 보낸다.

## 유지 여부

현재 상태: 임시 탐색 문서로 유지한다.

보관 기준:
- 반복적인 소스 주석 발굴을 줄인다.
- `§1~§21`의 안전 계약을 한 화면에서 비교하게 해 준다.
- 후속 정리 wave에서 같은 판단 기준을 재사용할 수 있다.

폐기 기준:
- 내용이 `section-reference.md`와 거의 중복된다.
- 후속 wave 이후 오래된 병렬 레퍼런스가 된다.
- 실제 코드 계약과 맞지 않는 항목을 갱신하지 못한다.

## §1~§21 정리 맵

| 섹션 | 정리한 주석 유형 | 코드에 남긴 이유 | 상세 근거 위치 | 추후 판단 |
|---|---|---|---|---|
| §1 | 상수, 저장소 키, 스키마 마이그레이션, 카테고리 catalog의 오래된 버전 anchor | 키 변경, schema version, ring slot, catalog ID는 잘못 바꾸면 저장 데이터와 배치 검증이 어긋난다. | `section-reference.md` §1, `comment-policy.md` 섹션별 정리 방식, completed wave 1 plan Task 2 | 마이그레이션 step과 catalog 계약만 코드 가까이에 남기고, 버전 설명은 문서 기준으로 유지한다. |
| §2 | 유틸리티의 패치 번호, 손상 localStorage 격리, 마스킹, debug surface 설명 | 느슨한 파싱, 손상 JSON, debug opt-in은 실패 시 잘못된 ID 처리나 민감 정보 노출로 이어질 수 있다. | `section-reference.md` §2, `comment-policy.md` 스크립트 안에 남기는 주석 | 위험 경고는 유지하되, helper 역할 설명은 source-navigation과 section reference로 보낸다. |
| §3 | Activity ring의 opt-in debug와 meta 복사 관련 버전 주석 | activity meta는 순환 객체와 큰 객체를 다루므로 로그 저장 실패나 과다 노출을 막는 이유가 필요하다. | `section-reference.md` §3, `comment-policy.md` 보안/노출 방지 기준 | debounce 손실 가능성과 debug surface 계약만 남기고, 로그 구조 설명은 문서에서 관리한다. |
| §4 | API wrapper의 stale 응답, content-type, task result 파싱 관련 히스토리 주석 | TMS 응답이 다른 segment를 가리키거나 로그인 HTML을 돌려주면 잘못된 번역 적용으로 이어질 수 있다. | `section-reference.md` §4, `patch-history.md`, completed wave 1 plan Task 2 | fail-closed와 ID 검증 이유는 코드에 남기고, 버전별 도입 배경은 patch history로 보낸다. |
| §5 | placeholder, printf, BBCode, HTML href, 한자 검사 edge case의 긴 설명 | 토큰 검증을 단순화하면 placeholder 순서, 중복, 보호 토큰 판정이 깨져 번역 품질 검증이 오염된다. | `section-reference.md` §5, `comment-policy.md` placeholder/token edge case 기준 | 회귀 위험이 큰 토큰 판정 이유는 남기고, 패턴 확장 이력은 문서로만 추적한다. |
| §6 | textarea selector, strict lookup, native setter 주입의 리뷰 대응 주석 | apply/adopt 경로는 잘못된 textarea를 잡으면 다른 segment에 번역을 쓸 수 있다. | `section-reference.md` §6, `comment-policy.md` 외부 의존 기준 | strict 경로와 TMS DOM 의존만 코드에 남기고, selector 우선순위 설명은 section reference에 둔다. |
| §7 | session CRUD, TTL prune, 저장 tuning, workspace stats의 버전 anchor | 세션 저장 구조와 import metadata는 잘못 정리하면 대화 이력과 batch seed 추적이 손상될 수 있다. | `section-reference.md` §7, completed wave 1 plan Scope/Task 2 | 데이터 구조 계약은 문서 기준으로 두고, 타입 가드나 prune 조건처럼 실수 위험이 큰 부분만 짧게 남긴다. |
| §8 | IndexedDB backup/restore, rollback, timeout, partial restore 관련 긴 안전 설명 | 백업은 localStorage 손실 복구용 안전망이라 실패 시 원본을 바꾸지 않는 fail-closed 계약이 중요하다. | `section-reference.md` §8, `comment-policy.md` 데이터 손실 방지 기준 | restore/import 원자성, 사전 백업, timeout 처리 이유는 코드와 문서 양쪽에 짧게 유지한다. |
| §9 | prompt slot, category guideline, phase config, active prompt ID의 오래된 버전 anchor | 프롬프트 fallback, category ID 정규화, droppedIds meta, checklistOnly는 배치 입력 품질과 토큰 사용량에 직접 영향을 준다. | `section-reference.md` §9, `state-data-map.md` prompt/config 저장 키, completed wave 2 plan Task 2 | 저장소 키와 fallback 의도는 코드에 짧게 남기고, 버전별 도입 배경은 문서로 관리한다. |
| §10 | active segment lookup과 final candidate helper 주변의 과거 패치 설명 | 현재 wave에서 제거할 inline version anchor는 없지만, DOM fallback은 다른 segment 오판을 막는 핵심 계약이다. | `section-reference.md` §10, `verification-matrix.md` active segment checks | DOM 탐색 조건과 final candidate 판정은 section reference 중심으로 추적한다. |
| §11 | applied-from-batch orphan cleanup의 버전 anchor | run 삭제, GC, restore/import 뒤 orphan applied 기록이 남으면 review 표와 적용 상태가 틀릴 수 있다. | `section-reference.md` §11, `state-data-map.md` applied storage | cleanup 이유는 코드에 짧게 남기고, 저장 구조와 마이그레이션 설명은 문서에 둔다. |
| §12 | review override object guard, legacy migration, save result, includeOverrides 비교 설명 | override 저장 구조가 섞이면 사용자가 보존한 최종 검수문이 사라지거나 비교 결과가 틀어질 수 있다. | `section-reference.md` §12, `state-data-map.md` review override storage | 객체 구조 guard와 비교 계약만 코드 가까이에 두고, 버전별 변경은 patch history에 둔다. |
| §13 | batch-to-chat seed/import fallback 관련 배경 설명 | 빈 결과를 잘못 seed하면 일반 채팅 기록과 batch run 연결이 어긋난다. | `section-reference.md` §13, `architecture-overview.md` batch-to-chat flow | 현재 wave에서 제거할 inline version anchor는 없으며, seed/import 계약은 문서 기준으로 유지한다. |
| §14 | prefix prompt workflow mode와 substring fallback 호환 설명 | 일반 채팅과 batch workflow prompt가 섞이면 잘못된 output contract가 모델에 전달될 수 있다. | `section-reference.md` §14, `cat-tool-chat-api-contract.md` prefix prompt contract | explicit flag의 이유는 코드에 남기고, legacy fallback 배경은 문서로 보낸다. |
| §15 | batch run state, readback, prompt build, attempt_id, stale result 판정의 긴 버전 anchor | batch 실행은 저장소, API readback, 프롬프트 구성, 결과 검증이 이어져 있어 fail-open이 곧 잘못된 번역 적용으로 이어질 수 있다. | `section-reference.md` §15, `state-data-map.md` batch run storage, `verification-matrix.md` batch checks | fail-closed, attempt echo, active hijack, backup trigger 같은 위험 계약만 코드에 짧게 남긴다. |
| §16 | modal template/style/select UI의 오래된 버전 anchor | modal CSS와 template 주석은 selector/class 계약과 시각 상태를 설명하지만, 패치 번호가 남으면 실제 구조 파악을 방해한다. | `section-reference.md` §16, `modal-ui-map.md`, completed wave 3 plan Task 2 | responsive/narrow, status badge, final edit, category card 구조 이유만 짧게 남긴다. |
| §17 | attach/review/batch/history handler의 버전 anchor | handler는 batch lock, render token, fail-closed, delete cleanup처럼 사용자 데이터에 직접 닿는 동작을 묶는다. | `section-reference.md` §17, `architecture-overview.md`, `verification-matrix.md` handler checks | race/fail-closed/cleanup 이유는 코드에 남기고, UI 도입 이력은 patch history로 보낸다. |
| §18 | modal lifecycle의 segment watcher/race guard 주석 | 빠른 segment 전환 중 오래된 async 결과가 UI를 덮으면 다른 segment 컨텍스트가 표시될 수 있다. | `section-reference.md` §18, `modal-ui-map.md` lifecycle links | token/stringId guard와 currentSegment 초기화 이유만 유지한다. |
| §19 | chat flow의 runId tag, override harden, segment snapshot, strict lookup 주석 | 일반 채팅 결과를 잘못된 run 또는 textarea에 적용하면 검수 결과와 TMS 저장 대상이 엇갈린다. | `section-reference.md` §19, `architecture-overview.md` chat flow | runId/review jump, snapshot, strict lookup 이유는 코드 가까이에 둔다. |
| §20 | settings panel, phase prompt, category guideline, workspace restore/export 관련 버전 anchor | 설정 패널은 prompt, category, backup/restore, import/export 상태를 함께 바꾸므로 잘못된 저장/복원은 데이터 손실로 이어질 수 있다. | `section-reference.md` §20, `state-data-map.md`, `modal-ui-map.md` settings links | restore/import confirm, panel refresh, category panel positioning 같은 위험 계약만 남긴다. |
| §21 | hotkey/debug surface/version diagnostics 주석 | debug surface를 항상 노출하면 민감 정보나 내부 상태가 불필요하게 열릴 수 있다. | `section-reference.md` §21, `comment-policy.md` debug surface 기준 | opt-in gate와 version diagnostic 목적만 짧게 유지한다. |

## 사용 방식

- 주석 삭제 여부를 다시 판단할 때는 먼저 이 표에서 섹션과 위험 유형을 찾는다.
- 실제 함수 위치와 entry point는 `section-reference.md`와 `source-navigation.md`를 본다.
- 삭제된 원문 주석은 이 문서에 복사하지 않고 git 이력에서 확인한다.
