# Userscript 빌드 흐름

이 문서는 `cat-tool-chat.user.js`가 커질 때를 대비한 최소 빌드 기반을 설명한다.

## 현재 구조

- `src/cat-tool-chat.user.js`
  - 사람이 수정하는 원본 파일이다.
  - 현재는 아직 모듈 분리 전이라 루트 파일과 같은 단일 파일 복사본이다.
- `cat-tool-chat.user.js`
  - Tampermonkey가 설치/업데이트하는 배포 파일이다.
  - `npm run build`로 `src` 원본에서 생성한다.
- `tools/build-userscript.js`
  - 빌드, watch, 최신성 검사를 담당한다.

## 명령

```powershell
npm run build
```

`src/cat-tool-chat.user.js`를 루트 `cat-tool-chat.user.js`로 반영한다.

```powershell
npm run watch
```

`src/cat-tool-chat.user.js` 변경을 감시하다가 저장될 때마다 자동 빌드한다.

```powershell
npm run build:check
```

루트 배포 파일이 `src` 원본과 같은지 검사한다. 다르면 실패하므로 커밋/푸시 전에 실행한다.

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

다음 리팩터링에서는 `src/cat-tool-chat.user.js`를 여러 모듈로 나누고, 빌드 단계에서 하나의 `cat-tool-chat.user.js`로 합치면 된다. 그 전까지는 기존 Tampermonkey 업데이트 경로를 그대로 유지한다.
