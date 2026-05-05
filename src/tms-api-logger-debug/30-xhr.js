  function installXhrLogger() {
    if (typeof window.XMLHttpRequest !== 'function') return;

    const NativeXMLHttpRequest = window.XMLHttpRequest;

    function LoggedXMLHttpRequest() {
      const xhr = new NativeXMLHttpRequest();
      const nativeOpen = xhr.open;
      const nativeSend = xhr.send;

      xhr.open = function(method, url, ...rest) {
        this._tmsLoggerMethod = method;
        this._tmsLoggerUrl = getUrlString(url);
        return nativeOpen.call(this, method, url, ...rest);
      };

      xhr.send = function(body) {
        const url = this._tmsLoggerUrl || '';
        if (isApiUrl(url)) {
          addLog({
            kind: 'XHR-REQ',
            method: this._tmsLoggerMethod,
            url,
            body: parseMaybeJson(body),
          });
          this.addEventListener('load', () => {
            addLog({
              kind: 'XHR-RES',
              url,
              status: this.status,
              body: parseMaybeJson(this.responseText),
            });
          });
        }
        return nativeSend.call(this, body);
      };

      return xhr;
    }

    LoggedXMLHttpRequest.prototype = NativeXMLHttpRequest.prototype;
    for (const key of ['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE']) {
      LoggedXMLHttpRequest[key] = NativeXMLHttpRequest[key];
    }
    window.XMLHttpRequest = LoggedXMLHttpRequest;
  }
