  // Privileged loopback requests avoid HTTPS mixed-content and private-network fetch limits.
  function requestLocalJson(method, url, body, timeout = 3000) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('Tampermonkey에서 새 스크립트 권한을 허용해 주세요.'));
        return;
      }
      GM_xmlhttpRequest({ method, url, timeout,
        headers: { 'Content-Type': 'application/json', 'X-Local-Client': 'userscript' },
        data: body === undefined ? undefined : JSON.stringify(body),
        onload(response) {
          try {
            const result = JSON.parse(response.responseText);
            if (response.status < 200 || response.status >= 300) throw new Error(result.error || `HTTP ${response.status}`);
            resolve(result);
          } catch (error) { reject(error); }
        },
        onerror: () => reject(new Error('로컬 검사 수신기에 연결할 수 없습니다. CLI serve 실행을 확인해 주세요.')),
        ontimeout: () => reject(new Error('로컬 검사 수신기 응답 시간이 초과되었습니다.')),
      });
    });
  }
