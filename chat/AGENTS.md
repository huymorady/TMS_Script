# Chat 작업 허브 규칙

## 문서 역할
- 이 폴더는 `cat-tool-chat.user.js`와 `src/cat-tool-chat/` 작업의 문서, 참고 자료, 작업 계획을 모아두는 허브다.
- 실제 배포 스크립트는 루트 `cat-tool-chat.user.js`에 남긴다.
- 실제 원본 소스는 `src/cat-tool-chat/`에 남긴다.

## 적용 범위
- 이 문서는 `chat/` 아래 문서와 참고 자료 작업에 직접 적용된다.
- `src/cat-tool-chat/AGENTS.md`는 이 문서를 참조한다. chat 소스 작업 전에도 이 문서를 먼저 확인한다.
- 루트의 다른 스크립트(`cat-tool-tb.user.js`, `cat-tool-shortcuts.user.js`, `cat-tool-lookup.user.js`)에는 이 규칙을 일반화하지 않는다.

## 주요 위치
- 원본 소스: `../src/cat-tool-chat/`
- 배포 파일: `../cat-tool-chat.user.js`
- 문서 허브: `docs/README.md`
- 구조 안내: `docs/source-navigation.md`
- 모듈 레퍼런스: `docs/section-reference.md`
- 알려진 이슈: `docs/known-issues.md`
- 빌드 흐름: `docs/build-workflow.md`
- 참고 자료: `reference/`

## 작업 규칙
- `cat-tool-chat.user.js`는 빌드 결과물이다. 직접 편집하지 않는다.
- 소스 수정은 `src/cat-tool-chat/`에서 진행하고, 이후 `npm run build`로 배포 파일을 갱신한다.
- 원본 파일을 추가하거나 이동하면 `src/cat-tool-chat/manifest.json`과 `docs/source-navigation.md`를 함께 확인한다.
- 구조나 함수 역할이 바뀌면 `docs/section-reference.md`와 `docs/source-navigation.md`를 함께 갱신한다.
- 큰 흐름이 바뀌면 `docs/architecture-overview.md`도 갱신한다.
- 해결한 이슈는 `docs/known-issues.md`의 해결 섹션으로 옮긴다.
- 문서 이동 후에는 `rg "docs/|architecture-overview|section-reference|known-issues|source-navigation"`로 오래된 링크를 확인한다.
- 프로젝트 루트 기준 `체크용 문서/test_v31.js`, `체크용 문서/browser_use_handoff.md` 같은 로컬 검증 자료는 명시 요청 없이는 정식 문서 허브로 편입하지 않는다.

## 검증
- 기본 검증: `npm run verify`
- 로컬 회귀 보조: `node --test tests\*.test.js`
- 빌드/watch 기반을 건드렸으면 watch 스모크도 확인한다.
- 문서만 이동한 작업도 최소한 링크 검색과 `git diff --check`를 통과해야 한다.
