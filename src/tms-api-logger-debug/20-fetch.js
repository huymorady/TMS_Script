  function installFetchLogger() {
    if (typeof window.fetch !== 'function') return;

    const nativeFetch = window.fetch;
    window.fetch = async function(...args) {
      const [url, opts = {}] = args;
      const urlStr = getUrlString(url);
      const isApi = isApiUrl(urlStr);

      if (isApi) {
        addLog({
          kind: 'FETCH-REQ',
          method: opts.method || 'GET',
          url: urlStr,
          body: parseMaybeJson(opts.body),
        });
      }

      const res = await nativeFetch.apply(this, args);

      if (isApi && res && typeof res.clone === 'function') {
        res.clone().text().then((text) => {
          addLog({
            kind: 'FETCH-RES',
            url: urlStr,
            status: res.status,
            body: parseMaybeJson(text),
          });
        }).catch(() => {});
      }

      return res;
    };
  }
