# TMS API source notes

이 폴더는 `TMS CAT 툴 API 레퍼런스`에 통합하기 전의 추출 원본을 보관한다.

## 원칙
- 이 폴더의 문서는 raw source note다. 최신 판단 기준은 상위의 `TMS CAT 툴 API 레퍼런스`다.
- 새 source note를 추가하면 파일명에 수집 맥락이나 버전을 넣는다.
- source note에서 공식 레퍼런스로 반영한 내용은 레퍼런스의 변경 이력과 검증 백로그에 남긴다.
- 스크립트 구현 계약으로 분리한 내용은 상위의 `cat-tool-chat-api-contract.md`에 남긴다.
- source note끼리 내용이 충돌하면 최신 실측 또는 현재 코드로 다시 확인한 뒤 공식 레퍼런스에 반영한다.

## 현재 보관 문서
- `tms-api-reference-v5.0-v5.1-cat-tool-tb.md`: `cat-tool-tb` v5.0~v5.1 작업 중 관찰한 API 동작.
- `tms-api-reference-v9.md`: v0.4.0~v0.5.0 패치 시리즈 대화에서 추출한 v9 보강 노트.
- `tms-api-reference-v0.7.48-code-contract.md`: `cat-tool-chat.user.js` v0.7.48 코드에서 역추출한 API 래퍼 계약. 최신 정리본은 상위의 `cat-tool-chat-api-contract.md`를 본다.
