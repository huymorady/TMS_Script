  function installWebSocketLogger() {
    if (typeof window.WebSocket !== 'function') return;

    const NativeWebSocket = window.WebSocket;

    function LoggedWebSocket(url, protocols) {
      const urlStr = getUrlString(url);
      addLog({ kind: 'WS-OPEN', url: urlStr });

      const ws = protocols !== undefined
        ? new NativeWebSocket(url, protocols)
        : new NativeWebSocket(url);
      const nativeSend = ws.send;

      ws.send = function(data) {
        addLog({
          kind: 'WS-SEND',
          url: urlStr,
          data: String(data).slice(0, MAX_WS_LOG_LENGTH),
        });
        return nativeSend.call(this, data);
      };

      ws.addEventListener('message', (event) => {
        addLog({
          kind: 'WS-RECV',
          url: urlStr,
          data: String(event.data).slice(0, MAX_WS_LOG_LENGTH),
        });
      });

      return ws;
    }

    LoggedWebSocket.prototype = NativeWebSocket.prototype;
    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) {
      LoggedWebSocket[key] = NativeWebSocket[key];
    }
    window.WebSocket = LoggedWebSocket;
  }
