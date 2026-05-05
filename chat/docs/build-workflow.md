# Userscript 빌드 흐름

이 문서는 `cat-tool-chat.user.js`가 커질 때를 대비한 최소 빌드 기반을 설명한다.

## 현재 구조

- `src/cat-tool-chat/manifest.json`
  - 빌드에 포함할 소스 조각과 순서를 정의한다.
- `src/cat-tool-chat/sections/*.js`, `src/cat-tool-chat/sections/*/*.js`
  - 사람이 수정하는 원본 섹션 파일이다.
  - 현재는 `§1~§21` ToC 기준 1차 분리와 `§16`, `§17`, `§20` 큰 섹션의 2차 물리 분리 상태다.
- `cat-tool-chat.user.js`
  - Tampermonkey가 설치/업데이트하는 배포 파일이다.
  - `npm run build`로 manifest 순서의 소스 조각을 합쳐 생성한다.
- `tools/build-userscript.js`
  - 빌드, watch, 최신성 검사를 담당한다.
- `src/shared/*.js`
  - 여러 userscript가 함께 쓸 수 있는 공통 helper 보관함이다.
  - 각 스크립트 manifest에서 `../shared/<파일명>.js`로 참조할 수 있다.
  - 현재는 보관함만 준비됐고, chat manifest에는 아직 연결하지 않았다.

## 명령

```powershell
npm run build
```

`src/cat-tool-chat/manifest.json` 순서대로 소스 조각을 합쳐 루트 `cat-tool-chat.user.js`로 반영한다.

```powershell
npm run watch
```

각 userscript manifest와 소스 조각 변경을 감시하다가 저장될 때마다 자동 빌드한다. manifest가 `../shared/*.js`를 참조하면 해당 공유 helper 변경도 감시 대상에 포함된다.

```powershell
npm run build:check
```

루트 배포 파일이 manifest 조립 결과와 같은지 검사한다. 다르면 실패하므로 커밋/푸시 전에 실행한다.

```powershell
npm run check:syntax
npm test
```

배포 파일 문법 검사와 빌드 도구 테스트를 실행한다.

```powershell
npm run verify
```

최신성 검사, 문법 검사, 빌드 도구 테스트를 한 번에 실행한다.

## 다음 단계

다음 리팩터링에서는 `src/shared/`의 낮은 위험도 helper부터 각 스크립트 manifest에 연결한다. 연결 시에는 중복 local helper를 제거하고 `npm run verify`로 배포 파일 최신성을 확인한다.
