# Shared UI Theme Helper Plan

Status: Completed

**Goal:** `src/shared/`에 TMS userscript UI 공통 기준을 담은 1차 디자인 부품을 추가한다. 이번 단계에서는 실제 스크립트 manifest에 적용하지 않고, 다음 `lookup` 적용 패치에서 가져다 쓸 수 있는 토큰과 기본 클래스 CSS만 준비한다.

**Scope:** 디자인 토큰, 기본 패널/헤더/버튼/입력/테이블/토스트 스타일 빌더, 문서 갱신, 구조 테스트 보강.

**Non-goals:** `cat-tool-chat` 모달 구조 변경, `lookup`/`tb`/`shortcuts` 실제 스타일 교체, userscript 버전 변경.

---

## Files

| File | Change |
|---|---|
| `src/shared/ui-theme.js` | 공통 UI 토큰과 기본 CSS 빌더 추가 |
| `src/shared/README.md` | helper 목록에 `ui-theme.js` 추가 |
| `docs/scripts-inventory.md` | 공통 유지 후보와 helper 목록 갱신 |
| `tools/userscript-standards.tests.js` | 새 shared helper 계약 테스트 추가 |

## Tasks

- [x] Add `src/shared/ui-theme.js`
- [x] Add shared helper contract test
- [x] Update shared documentation
- [x] Run focused and full verification
- [x] Move this plan to `docs/plans/completed/`
