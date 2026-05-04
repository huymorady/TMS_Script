# cat-tool-chat 문서 허브

이 폴더는 `cat-tool-chat.user.js` 작업 문서를 모아두는 허브다.

## 먼저 볼 문서
- 전체 구조: [architecture-overview.md](architecture-overview.md)
- 모달 UI 구조 지도: [modal-ui-map.md](modal-ui-map.md)
- 상태/저장소 지도: [state-data-map.md](state-data-map.md)
- 소스 위치와 함수 역할 규칙: [source-navigation.md](source-navigation.md)
- 모듈별 레퍼런스: [section-reference.md](section-reference.md)
- 검증 매트릭스: [verification-matrix.md](verification-matrix.md)
- 패치 플레이북: [patch-playbook.md](patch-playbook.md)
- 주석 / 문서화 정책: [comment-policy.md](comment-policy.md)
- 주석 정리 맵: [comment-rationale-map.md](comment-rationale-map.md)
- 패치 역사 노트: [patch-history.md](patch-history.md)
- 알려진 이슈와 해결 기록: [known-issues.md](known-issues.md)
- 빌드와 watch 흐름: [build-workflow.md](build-workflow.md)

## 작업 계획
- 진행 중 계획은 [plans/](plans/)에 두고, 완료된 계획은 [plans/completed/](plans/completed/)로 옮긴다.
- 오래된 계획도 경로 변경 이력과 의사결정 근거로 남긴다.

## 참고 자료
- API와 프롬프트 원문은 [../reference/](../reference/)에 둔다.
- 서버 API 사실 레퍼런스는 [../reference/TMS CAT 툴 API 레퍼런스](../reference/TMS%20CAT%20툴%20API%20레퍼런스)를 기준으로 본다.
- `cat-tool-chat`의 API 호출/응답 해석 계약은 [../reference/cat-tool-chat-api-contract.md](../reference/cat-tool-chat-api-contract.md)를 기준으로 본다.
- TMS API 검증 백로그는 [../reference/tms-api-verification-backlog.md](../reference/tms-api-verification-backlog.md)에 둔다.
- API 레퍼런스에 통합하기 전의 추출 원본은 [../reference/source-notes/](../reference/source-notes/)에 보관한다.

## 소스와 배포 파일
- 원본 소스: `../../src/cat-tool-chat/`
- 배포 파일: `../../cat-tool-chat.user.js`
- 조립 순서: `../../src/cat-tool-chat/manifest.json`

배포 파일은 직접 수정하지 않고, 원본 수정 후 `npm run build`로 갱신한다.
