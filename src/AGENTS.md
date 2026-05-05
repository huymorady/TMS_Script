# Userscript Source Rules

## 적용 범위
- 이 문서는 `src/` 아래 userscript 원본 폴더의 공통 규칙이다.
- `src/cat-tool-chat/`에는 더 구체적인 `AGENTS.md`가 있으므로 그 문서를 우선한다.

## 작업 원칙
- 루트의 `.user.js` 파일은 Tampermonkey 배포 결과물이다.
- 비-chat 스크립트의 현재 원본은 각 `src/<스크립트명>/00-userscript.js`다.
- 원본을 수정한 뒤 `npm run build`로 루트 배포 파일을 갱신한다.
- 원본 파일을 쪼개면 같은 폴더의 `manifest.json`에 조립 순서를 추가한다.
- 공통 함수 분리는 아직 적용하지 않는다. 공통 분리를 시작하면 `src/shared/`와 관련 문서를 먼저 만든다.

## 검증
- 기본 검증: `npm run verify`
- 로컬 보조 검증: `npm run test:local`
