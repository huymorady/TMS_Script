  function getNativeValueSetter(element) {
    if (!element) return null;
    const doc = element.ownerDocument || document;
    const win = doc.defaultView || window;
    const tagName = String(element.tagName || "").toUpperCase();
    let proto = null;
    if (tagName === "TEXTAREA") proto = win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype;
    else if (tagName === "INPUT") proto = win.HTMLInputElement && win.HTMLInputElement.prototype;
    const descriptor = proto && Object.getOwnPropertyDescriptor(proto, "value");
    return descriptor && descriptor.set ? descriptor.set : null;
  }

  function dispatchValueEvents(element, options = {}) {
    if (!element) return;
    const dispatchChange = options.dispatchChange !== false;
    const doc = element.ownerDocument || document;
    const win = doc.defaultView || window;
    const EventCtor = win.Event || Event;
    element.dispatchEvent(new EventCtor("input", { bubbles: true }));
    if (dispatchChange) element.dispatchEvent(new EventCtor("change", { bubbles: true }));
  }

  function setNativeValue(element, value, options = {}) {
    if (!element) return null;
    const setter = getNativeValueSetter(element);
    if (setter) setter.call(element, value);
    else element.value = value;
    dispatchValueEvents(element, options);
    return element;
  }

  function setTextareaValue(textarea, value, options = {}) {
    return setNativeValue(textarea, value, { dispatchChange: true, ...options });
  }

  function setInputValue(input, value, options = {}) {
    return setNativeValue(input, value, { dispatchChange: false, ...options });
  }
