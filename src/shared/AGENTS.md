# Shared Userscript Source Rules

## 적용 범위
- 이 폴더는 여러 userscript가 함께 쓸 수 있는 작은 헬퍼 조각을 보관한다.
- 각 파일은 manifest에서 `../shared/<file>.js` 형태로 포함하는 빌드 조각이다.

## 작성 원칙
- 업무 로직, TMS phase 흐름, 화면별 UI 문자열은 넣지 않는다.
- 브라우저 공통 동작만 둔다: HTML escape, DOM 값 주입, 드래그, 클립보드, 단축키 소비, 로드 로그.
- 특정 스크립트의 상수나 localStorage key에 의존하지 않는다.
- 새 헬퍼를 추가하면 `README.md`, `docs/scripts-inventory.md`, 문법 검사 대상을 함께 확인한다.
- 실제 스크립트에 적용할 때는 해당 스크립트 manifest에서 IIFE open 뒤, 사용 파일 앞에 배치한다.

## 검증
- 기본: `npm run verify`
- 빌드 도구를 함께 바꾸면 `node --test tools\build-userscript.tests.js`를 먼저 본다.
