# cat-tool-chat 소스 규칙

## 상위 규칙
- 이 폴더는 chat 작업 허브 규칙을 따른다.
- 작업 전 `../../chat/AGENTS.md`를 먼저 확인한다.

## 소스 작업 원칙
- 루트 `cat-tool-chat.user.js`는 배포 결과물이다. 직접 편집하지 않는다.
- 실제 수정은 이 폴더의 원본 파일에서 진행한다.
- 원본 파일을 추가, 삭제, 이동하면 `manifest.json` 조립 순서를 함께 확인한다.
- 수정 후 `npm run build`로 루트 배포 파일을 갱신한다.
- 배포 동작 변경이면 `SCRIPT_VERSION`, userscript header, ToC 버전을 함께 맞춘다.

## 문서 동기화
- 함수 역할이나 파일 위치가 바뀌면 `../../chat/docs/source-navigation.md`와 `../../chat/docs/section-reference.md`를 갱신한다.
- 배치/채팅 큰 흐름이 바뀌면 `../../chat/docs/architecture-overview.md`도 갱신한다.
- 해결된 이슈는 `../../chat/docs/known-issues.md`에 남긴다.

## 검증
- 기본: `npm run verify`
- 필요 시: `node --test tests\*.test.js`
