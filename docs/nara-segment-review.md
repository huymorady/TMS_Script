# 세그먼트별 나라 맞춤법 검사 기록

## 설치

1. Tampermonkey의 CAT 단축키를 `cat-tool-shortcuts.user.js` v7.2로, 나라 자동 검사를 `nara-speller-auto.user.js` v1.5로 교체한다. 이전 버전과 중복 활성화하지 않는다.
2. 추가된 `GM_xmlhttpRequest`와 `127.0.0.1` 연결 권한을 허용한다. 외부 서버로 원문을 추가 전송하는 기능이 아니라 이 컴퓨터의 수신기에 기록하는 권한이다. 기존처럼 번역문은 나라 사이트에서 검사된다.
3. 변경된 단축키가 적용되도록 TMS를 새로고침한다. TMS의 미저장 편집은 먼저 확인한다.
4. PowerShell에서 저장소 폴더로 이동한 뒤 아래 수신기를 실행한다. Node.js만 필요하고 추가 패키지는 없다.

```powershell
# 실제 번역 작업 폴더 아래 기록 저장 위치로 바꾼다.
$data = 'C:\실제_번역_작업폴더\nara-review'
node tools/nara-review-cli.js serve --data-dir $data
```

수신기는 `127.0.0.1:17843`에만 연결된다. 실행한 터미널을 열어 둔다. 종료는 Ctrl+C. 포트가 사용 중이면 오류를 출력하며 다른 프로세스를 종료하지 않는다. 상시 서비스나 자동 시작 항목은 설치하지 않는다. 브라우저와 수신기는 같은 컴퓨터에서 실행한다.

## 검사와 출력

1. TMS에서 검사할 **번역 입력칸**을 선택하고 Alt+S.
2. 세그먼트 기록을 만들고 나라 탭으로 이동한다. 연결된 검사는 기록에 저장한 번역문을 사용하므로 중간에 클립보드가 바뀌어도 다른 문장으로 검사하지 않는다.
3. 결과 화면 왼쪽 아래에 `세그먼트 … 결과 저장 완료`가 표시된다.
4. 다른 PowerShell에서 같은 `$data`를 지정하고 출력한다.

```powershell
node tools/nara-review-cli.js report --data-dir $data
node tools/nara-review-cli.js report --data-dir $data --format json --out result.json
node tools/nara-review-cli.js report --data-dir $data --format csv --out result.csv
node tools/nara-review-cli.js report --data-dir $data --file-id 31976 --out result.md
```

`--out`은 기존 파일을 덮어쓰지 않는다. 기본 표는 파일 ID, 세그먼트 번호, 원문, 검사 당시 번역문, 맞춤법 검사 결과, 검사 ID를 포함한다. CSV는 Excel 수식 해석을 막기 위해 해당 문자열 앞에 작은따옴표를 추가한다. 정확한 원문 문자열 보존은 JSON을 사용한다.

같은 세그먼트를 다시 검사하면 별도 검사 ID로 쌓이며 과거 결과를 덮어쓰지 않는다. 결과 저장은 자동 교정이나 TMS 번역문 수정/저장을 하지 않는다. TMS 자체의 blur 저장 동작은 기존 사이트 동작이다.

## 식별자와 상태

- `segmentNumber`: 행 HTML id, 현재 확인된 TMS API의 context. 화면의 `.string-index` 순번과 구분한다.
- `segmentId`: 행 data-key의 strings.id. 파일 ID/언어 ID도 함께 보관한다.
- `displayIndex`: 화면 순번은 참고값으로만 보관한다.
- `source`: 해당 `.string-item` 행의 원문.
- `translation`: 검사 버튼을 누른 순간의 편집 중 값. 앞뒤 공백과 줄바꿈을 보존한다.
- 상태: `pending`(대기/아직 미수집), `complete`(수집 완료), `check_failed`(입력/검사 실행 실패), `collection_failed`(결과 수집/연결 실패). `complete`이고 오류 수가 0일 때만 ‘지적 없음’이다.

나라 결과에서는 추천 버튼을 제외한 교정 문서의 원래 문장과 저장한 번역문을 대조한다. Windows CRLF/LF만 정규화한다. 오류 카드 개수도 화면의 오류 수와 대조한다. 불일치 시 완료로 기록하지 않는다. 대치어는 검사기가 제공한 후보이며 자동 선택한 확정 교정문이 아니다.

## 복구와 범위

- 수신기가 꺼져 있으면 일반 클립보드 검사로 열고 기록 연결 실패를 알린다. 이 검사에는 연결 기록이 없다. 수신기를 켠 후 TMS에서 Alt+S로 다시 검사한다.
- 결과 저장에 실패하면 수신기를 켜고 결과 화면의 재시도 버튼을 누른다. 그 탭에 보관한 추출 결과를 다시 보낸다.
- 새 탭은 별도 검사 ID를 사용하고, 같은 탭의 F5 및 결과 화면 이동은 sessionStorage로 연결을 유지한다. 연결 수명은 2시간이다.
- 이 버전은 **현재 세그먼트 한 건**만 연결한다. Alt+Shift+S 전체 검사는 기존 동작을 유지한다.
- 한 세그먼트라도 나라가 여러 페이지로 나누면 전체 문장 대조가 실패할 수 있다. 이 버전은 여러 결과 페이지를 자동 순회하지 않고 수집 실패로 표시한다.
- 메모 입력칸이나 알려진 TMS 행 구조 밖에서는 번호를 추정하지 않는다. 일반 검사로만 열린다.
- 나라가 오류 설명 구조를 바꾸면 수집 실패가 표시될 수 있다.

## 백업과 검증

`releases/nara-segment-review-baseline-v1.4-20261105/`에는 기능 추가 직전 나라 v1.4, 단축키 v7.1, 두 원본 디렉터리와 shared helper, 기존 나라 테스트 총 34개가 있고 `receipt.json`에 SHA-256을 기록했다. 되돌릴 때는 백업의 두 `.user.js` 내용으로 Tampermonkey 설치본을 교체한다.

검증:

- 기존 자동 입력 회귀 11개: 초기화로 값이 지워지거나 입력창이 교체되는 경우, 권한 실패, 직접 편집 보호 등.
- 실제 Chromium DOM 7개 시나리오: 실제 나라 결과 HTML(합성 시험 문장), 오류 2개/0개, 반복 오류, 누락 카드, 문장 불일치, 정확한 TMS 행과 메모 제외.
- 로컬 HTTP 수신기: 다중 검사 ID, 토큰, 잘못된 origin, 번역문/개수 불일치, 재전송, 완료 결과 보존, 실패 후 복구, Markdown/CSV/JSON 출력.
- F5/결과 이동/별도 탭/만료 연결 테스트.
- 실제 나라 사이트에 새 스크립트 로직을 실행해 오류 2개를 추출한 뒤 실제 수신기에 저장하고 [CLI 표](nara-review-example.md)를 생성했다. 이 시험은 GM 전송을 시험 어댑터로 대체했다. 사용자의 Tampermonkey 설치와 로컬 연결 권한을 포함한 Alt+S 전체 흐름은 아직 실환경 확인 전이다.

실제 번역 작업 자료와 토큰이 들어 있는 수신기 데이터 폴더는 저장소에 커밋하지 않는다. JSON 보고서에는 연결 토큰을 내보내지 않는다.
