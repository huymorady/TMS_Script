
    // ========================================================================
    // §6  번역 입력창 탐색 & 값 주입 (SPA가 변경을 감지하도록)
    // ========================================================================

    // 현재 활성 세그먼트의 번역 입력 textarea 찾기
    // TMS Naive UI 구조에 맞춤 (v0.3.0)
    function findStringItemByStringId(stringId) {
        const targetId = normalizeId(stringId);
        return $$('.string-item')
            .find(item => normalizeId(extractStringIdFromItem(item)) === targetId) || null;
    }

    const TRANSLATION_TEXTAREA_SELECTORS = Object.freeze([
        'textarea[data-tms-lang-input]',
        'textarea[data-tms-translation-input]',
        'textarea[data-role="translation"]',
        'textarea[aria-label*="译文"]',
        'textarea[aria-label*="translation" i]',
        'textarea[placeholder*="译文"]',
        'textarea[placeholder*="translation" i]',
        'textarea.translation-input',
    ]);

    function isWritableTranslationTextarea(textarea) {
        return !!(textarea
            && textarea.tagName === 'TEXTAREA'
            && !textarea.readOnly
            && !textarea.disabled
            && !modalEl?.contains(textarea));
    }

    function getElementDepthWithin(root, el) {
        if (!root || !el) return Number.MAX_SAFE_INTEGER;
        let depth = 0;
        let cur = el;
        while (cur && cur !== root) {
            depth += 1;
            cur = cur.parentElement;
        }
        return cur === root ? depth : Number.MAX_SAFE_INTEGER;
    }

    function findPreferredTranslationTextarea(item) {
        if (!item) return null;
        const candidates = [...item.querySelectorAll('textarea')]
            .filter(isWritableTranslationTextarea);
        if (!candidates.length) return null;

        const score = (textarea, index) => {
            const selectorRank = TRANSLATION_TEXTAREA_SELECTORS.findIndex(selector => {
                try { return textarea.matches(selector); }
                catch (_) { return false; }
            });
            return {
                textarea,
                selectorRank: selectorRank >= 0 ? selectorRank : TRANSLATION_TEXTAREA_SELECTORS.length,
                depth: getElementDepthWithin(item, textarea),
                index,
            };
        };
        return candidates
            .map(score)
            .sort((a, b) => (
                a.selectorRank - b.selectorRank
                || a.depth - b.depth
                || a.index - b.index
            ))[0]?.textarea || null;
    }

    function findTranslationTextareaInItem(item) {
        return findPreferredTranslationTextarea(item);
    }

    function findTranslationTextareaForStringId(stringId) {
        const item = findStringItemByStringId(stringId);
        return findTranslationTextareaInItem(item);
    }

    function findTranslationTextarea(stringId) {
        if (stringId) {
            const explicitTextarea = findTranslationTextareaForStringId(stringId);
            if (explicitTextarea) {
                dverbose(`#${stringId} string-item에서 번역 textarea 발견`);
                return explicitTextarea;
            }
        }

        // 1순위: 활성 string-item 내부의 번역 textarea
        const activeItem = findActiveStringItem();
        if (activeItem) {
            // .info-row 안의 번역 textarea (우측 번역 패널)
            const ta = findTranslationTextareaInItem(activeItem);
            if (ta) {
                dverbose('활성 string-item에서 번역 textarea 발견');
                return ta;
            }
        }

        // 2순위: 현재 포커스된 textarea (사용자가 방금 클릭한 것)
        const focused = document.activeElement;
        if (focused && focused.tagName === 'TEXTAREA' &&
            !modalEl?.contains(focused) && !focused.readOnly && !focused.disabled) {
            dverbose('포커스된 textarea 사용');
            return focused;
        }

        dwarn('활성 번역 textarea를 찾지 못함');
        return null;
    }

    // v0.7.32 (#D6-P2-9): strict 버전 — stringId에 정확히 속한 textarea만 허용.
    //   active item / focused fallback은 쓰지 않는다. 채팅 apply / adopt 같은 쓰기 경로에서
    //   사용자가 세그먼트를 바꾨 뒤 다른 칸에 자캊 쓰는 사고를 차단한다.
    function findTranslationTextareaStrict(stringId) {
        if (!stringId) return null;
        return findTranslationTextareaForStringId(stringId);
    }

    // textarea에 값 주입 + Vue/React가 변경 감지하도록 이벤트 디스패치
    function injectTextareaValue(textarea, value) {
        // React/Vue 공통: 네이티브 setter를 우회해서 값 주입
        const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLTextAreaElement.prototype, 'value'
        ).set;
        nativeSetter.call(textarea, value);

        // 변경 이벤트 연쇄 발생 (프레임워크가 반응하도록)
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));

        // Vue Naive UI를 위한 추가 처리: 해당 textarea를 감싸는 wrapper에도 이벤트
        const wrapper = textarea.closest('.n-input');
        if (wrapper) {
            wrapper.dispatchEvent(new Event('input', { bubbles: true }));
        }

        // 포커스 이동 (사용자가 바로 편집할 수 있도록)
        textarea.focus();

        return true;
    }
