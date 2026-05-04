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

## 명령

```powershell
npm run build
```

`src/cat-tool-chat/manifest.json` 순서대로 소스 조각을 합쳐 루트 `cat-tool-chat.user.js`로 반영한다.

```powershell
npm run watch
```

`src/cat-tool-chat/manifest.json`과 소스 조각 변경을 감시하다가 저장될 때마다 자동 빌드한다.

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

다음 리팩터링에서는 큰 함수 내부를 실제 기능 함수로 추출하면 된다. 그 전까지는 기존 Tampermonkey 업데이트 경로를 그대로 유지한다.
