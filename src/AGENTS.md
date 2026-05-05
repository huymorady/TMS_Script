# Userscript Source Rules

## 적용 범위
- 이 문서는 `src/` 아래 userscript 원본 폴더의 공통 규칙이다.
- `src/cat-tool-chat/`에는 더 구체적인 `AGENTS.md`가 있으므로 그 문서를 우선한다.

## 작업 원칙
- 루트의 `.user.js` 파일은 Tampermonkey 배포 결과물이다.
- 비-chat 스크립트의 현재 원본은 각 `src/<스크립트명>/manifest.json`에 등록된 chunk 파일이다.
- 원본을 수정한 뒤 `npm run build`로 루트 배포 파일을 갱신한다.
- 원본 파일을 쪼개면 같은 폴더의 `manifest.json`에 조립 순서를 추가한다.
- 공통 helper는 `src/shared/`에 둔다.
- 공통 helper를 실제 스크립트에 적용할 때는 `manifest.json`에 `../shared/<파일명>.js`를 추가하고, 중복 local helper를 함께 제거한다.
- `src/shared/`에는 브라우저 공통 동작만 둔다. phase, prompt, TMS API 같은 업무 로직은 각 스크립트 폴더에 남긴다.

## 검증
- 기본 검증: `npm run verify`
- 로컬 보조 검증: `npm run test:local`
