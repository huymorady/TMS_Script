
    // ========================================================================
    // §2  유틸리티
    // ========================================================================
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    function getCsrfToken() {
        const m = document.cookie.match(/csrftoken=([^;]+)/);
        return m ? m[1] : null;
    }

    function getUrlParams() {
        // URL hash: #/translating?projectId=237&fileId=26179&languageId=27&...
        const hashQuery = location.hash.split('?')[1] || '';
        const p = new URLSearchParams(hashQuery);
        return {
            projectId: p.get('projectId'),
            fileId: p.get('fileId'),
            languageId: p.get('languageId'),
            projectName: p.get('projectName'),
            fileName: p.get('fileName'),
            page: p.get('page') || '1',
            pageSize: p.get('pageSize') || p.get('page_size') || String(BATCH_DEFAULT_PAGE_SIZE),
        };
    }

    function parseRequiredInt(value, label) {
        // v0.7.21 (#B4): parseInt는 "123abc"도 123으로 통과시킨다. URL param 검증은 엄격하게.
        const s = String(value ?? '').trim();
        const shown = s ? `"${s.slice(0, 40)}${s.length > 40 ? '…' : ''}"` : '비어 있음';
        if (!/^-?\d+$/.test(s)) {
            throw new Error(`${label} 값을 URL에서 확인하지 못했습니다. 현재값: ${shown}`);
        }
        const n = parseInt(s, 10);
        if (!Number.isFinite(n)) {
            throw new Error(`${label} 값을 URL에서 확인하지 못했습니다. 현재값: ${shown}`);
        }
        return n;
    }

    function lsGet(key, def = null) {
        // v0.7.23 (#C2-P1-15): 손상된 JSON을 식별해서 격리소로 옮긴다.
        //   default 만 넘겨 조용히 더팝해 원소실되는 패턴을 차단.
        let raw = null;
        try { raw = localStorage.getItem(key); } catch { return def; }
        if (raw == null || raw === '') return def;
        try { return JSON.parse(raw); }
        catch (e) {
            try {
                const quarantineKey = `__tms_corrupted_${key}_${Date.now()}`;
                localStorage.setItem(quarantineKey, raw);
                console.error('[TMS Workflow] LS 손상 감지', key, '→', quarantineKey, e);
                if (typeof logActivity === 'function') {
                    logActivity('error', `LS 손상 격리: ${key} → ${quarantineKey}`, { len: raw.length, head: String(raw).slice(0, 80) });
                }
                if (typeof toast === 'function') {
                    try { toast(`${key} 데이터 손상 — 원본은 ${quarantineKey}에 보관. 워크스페이스 탭 > IDB 슬롯에서 복원하세요.`, 'error'); } catch {}
                }
            } catch (_) {}
            return def;
        }
    }
    // v0.7.18 (#4): 저장 성공/실패 반환.
    //   호출부에서 quota 등 실패를 감지해 UI/토스트로 올릴 수 있도록.
    //   과거 코드는 반환값을 무시하므로 호환성 문제 없음.
    function lsSet(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); return true; }
        catch (e) { console.error('[TMS Workflow] localStorage write failed', key, e); return false; }
    }
    function clampStorageTuningValue(key, value) {
        const limits = STORAGE_TUNING_LIMITS[key] || {};
        const fallback = STORAGE_TUNING_DEFAULTS[key];
        const n = Number(value);
        if (!Number.isFinite(n)) return fallback;
        const rounded = Math.round(n);
        return Math.max(limits.min, Math.min(limits.max, rounded));
    }
    function normalizeStorageTuning(raw = {}) {
        const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
        const out = {};
        for (const key of Object.keys(STORAGE_TUNING_DEFAULTS)) {
            out[key] = clampStorageTuningValue(key, source[key] == null ? STORAGE_TUNING_DEFAULTS[key] : source[key]);
        }
        return out;
    }
    function loadStorageTuning() {
        return normalizeStorageTuning(lsGet(LS_KEYS.STORAGE_TUNING, {}));
    }
    function saveStorageTuning(patch = {}) {
        const next = normalizeStorageTuning({ ...loadStorageTuning(), ...(patch || {}) });
        const ok = lsSet(LS_KEYS.STORAGE_TUNING, next);
        return ok ? next : loadStorageTuning();
    }
    function resetStorageTuning() {
        const next = normalizeStorageTuning(STORAGE_TUNING_DEFAULTS);
        const ok = lsSet(LS_KEYS.STORAGE_TUNING, next);
        return ok ? next : loadStorageTuning();
    }
    function getStorageTuningValue(key) {
        const tuning = loadStorageTuning();
        return tuning[key] == null ? STORAGE_TUNING_DEFAULTS[key] : tuning[key];
    }
    function getBatchRunRetentionPolicy() {
        const tuning = loadStorageTuning();
        return {
            keepRecent: tuning.batchRunsLimit,
            maxAgeDays: tuning.batchRunMaxAgeDays,
        };
    }
    const CORRUPTED_STORAGE_PREFIX = '__tms_corrupted_';
    const CORRUPTED_STORAGE_RETENTION_DAYS = 30;
    const DAY_MS = 24 * 60 * 60 * 1000;
    function parseCorruptedStorageTimestamp(key) {
        if (!String(key || '').startsWith(CORRUPTED_STORAGE_PREFIX)) return null;
        const suffix = String(key).slice(CORRUPTED_STORAGE_PREFIX.length).match(/_(\d{10,})$/);
        if (!suffix) return null;
        const ts = Number(suffix[1]);
        return Number.isFinite(ts) ? ts : null;
    }
    function pruneCorruptedStorageQuarantine({ now = Date.now(), retentionDays = CORRUPTED_STORAGE_RETENTION_DAYS } = {}) {
        let removed = 0;
        let kept = 0;
        const cutoff = now - (retentionDays * DAY_MS);
        try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (!key || !key.startsWith(CORRUPTED_STORAGE_PREFIX)) continue;
                const ts = parseCorruptedStorageTimestamp(key);
                if (ts != null && ts < cutoff) {
                    localStorage.removeItem(key);
                    removed++;
                } else {
                    kept++;
                }
            }
        } catch (e) {
            try { dwarn('LS 손상 격리 정리 실패', e); } catch (_) {}
            return { removed, kept, error: e };
        }
        if (removed > 0) {
            try { logActivity('cleanup', `오래된 LS 손상 격리 ${removed}개 정리`, { removed, kept, retentionDays }); } catch (_) {}
            try { dinfo(`오래된 LS 손상 격리 ${removed}개 정리`, { kept, retentionDays }); } catch (_) {}
        }
        return { removed, kept };
    }
    const _storageFallbackWarned = new Set();
    function warnStorageFallback(key, reason, meta = {}) {
        const tag = `${key}:${reason}`;
        if (_storageFallbackWarned.has(tag)) return;
        _storageFallbackWarned.add(tag);
        try { logActivity('warn', `LS 기본값 사용: ${key} — ${reason}`, meta); } catch (_) {}
        try { dwarn('LS 기본값 사용', key, reason, meta); } catch (_) {}
    }

    // v0.7.7 (#10): LS 스키마 버전 가드.
    // - 저장된 버전이 없으면(=신규 설치 또는 v0.7.6 이전) CURRENT로 도장만 찍는다.
    // - 저장 버전 < CURRENT: SCHEMA_MIGRATIONS의 step을 순서대로 실행 후 도장 갱신.
    // - 저장 버전 > CURRENT: 다운그레이드 시나리오. 스키마 변경 없이 경고만 남긴다 (데이터 보존 우선).
    function ensureSchemaVersion() {
        let stored;
        try { stored = lsGet(LS_KEYS.SCHEMA_VERSION, null); } catch { stored = null; }
        if (stored == null) {
            lsSet(LS_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
            return { migrated: false, from: null, to: CURRENT_SCHEMA_VERSION };
        }
        const from = Number(stored);
        if (!Number.isInteger(from) || from < 0) {
            console.warn('[TMS Workflow] schema version invalid, resetting to current', stored);
            lsSet(LS_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
            return { migrated: false, from: null, to: CURRENT_SCHEMA_VERSION };
        }
        if (from > CURRENT_SCHEMA_VERSION) {
            console.warn(`[TMS Workflow] stored schema (v${from}) is newer than this script (v${CURRENT_SCHEMA_VERSION}). 데이터 변경 없이 진행합니다.`);
            return { migrated: false, from, to: from, downgrade: true };
        }
        if (from === CURRENT_SCHEMA_VERSION) {
            return { migrated: false, from, to: from };
        }
        // from < CURRENT: 마이그레이션 실행
        let cur = from;
        while (cur < CURRENT_SCHEMA_VERSION) {
            const next = cur + 1;
            const step = SCHEMA_MIGRATIONS[next];
            if (typeof step !== 'function') {
                console.warn(`[TMS Workflow] migration step v${next} 없음 — 스키마 도장만 갱신합니다.`);
                cur = next;
                continue;
            }
            try {
                step();
                cur = next;
            } catch (e) {
                console.error(`[TMS Workflow] migration v${cur}→v${next} 실패`, e);
                // 실패 시 도장 갱신 중단 → 다음 실행에서 재시도
                lsSet(LS_KEYS.SCHEMA_VERSION, cur);
                return { migrated: true, from, to: cur, error: e };
            }
        }
        lsSet(LS_KEYS.SCHEMA_VERSION, cur);
        return { migrated: true, from, to: cur };
    }

    function escapeHtml(s) {
        if (s == null) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function toast(msg, type = 'info', ms = 3000) {
        // 기존 API Logger의 catToast 재사용 가능하면 사용
        if (window.catToast && typeof window.catToast[type] === 'function') {
            window.catToast[type](msg);
            return;
        }
        // 폴백: 간단한 자체 토스트 (색상은 모달의 design token과 동일)
        const PALETTE = { error: '#e74c3c', success: '#27ae60', warn: '#fbbf24', info: '#3498db' };
        const bg = PALETTE[type] || PALETTE.info;
        const el = document.createElement('div');
        el.textContent = msg;
        el.style.cssText = `
            position:fixed; top:20px; right:20px; z-index:999999;
            padding:10px 16px; border-radius:6px; color:#fff;
            font-size:13px; font-family:system-ui;
            background:${bg};
            box-shadow:0 4px 12px rgba(0,0,0,0.2);
        `;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), ms);
    }

    // v0.7.5: 로그 레벨 가드 — localStorage 'tms_workflow_log_level' (silent/error/warn/info/verbose)
    // 기본은 'warn' — info/verbose 는 디버깅 시에만. dverbose/dinfo/dwarn/derror 헬퍼로 wrap.
    const LOG_LEVEL_RANK = { silent: 0, error: 1, warn: 2, info: 3, verbose: 4 };
    const LOG_TAG = '[TMS-WF]';
    function getLogRank() {
        let lvl = 'warn';
        try {
            const stored = localStorage.getItem('tms_workflow_log_level');
            if (stored && LOG_LEVEL_RANK[stored] != null) lvl = stored;
        } catch {}
        return LOG_LEVEL_RANK[lvl];
    }
    let LOG_RANK = getLogRank();
    function dverbose(...args) { if (LOG_RANK >= 4) console.log(LOG_TAG, ...args); }
    function dinfo(...args) { if (LOG_RANK >= 3) console.log(LOG_TAG, ...args); }
    function dwarn(...args) { if (LOG_RANK >= 2) console.warn(LOG_TAG, ...args); }
    function derror(...args) { if (LOG_RANK >= 1) console.error(LOG_TAG, ...args); }

    const DEBUG_SURFACE_STORAGE_KEY = 'tms_workflow_debug_surface';
    let _debugSurfaceInvalidWarned = false;
    function getDebugSurfaceSetting({ warn = false } = {}) {
        let raw = null;
        try { raw = localStorage.getItem(DEBUG_SURFACE_STORAGE_KEY); } catch { raw = null; }
        const value = String(raw == null ? '' : raw).trim().toLowerCase();
        if (!value || value === 'off') return 'off';
        if (value === 'on') return 'on';
        if (warn && !_debugSurfaceInvalidWarned) {
            _debugSurfaceInvalidWarned = true;
            const shown = String(raw).slice(0, 40);
            try { toast(`${DEBUG_SURFACE_STORAGE_KEY} 값이 "${shown}"라서 off로 처리합니다. on/off만 사용하세요.`, 'warn', 5000); } catch (_) {}
            try { dwarn('debug surface 설정값 무시', { key: DEBUG_SURFACE_STORAGE_KEY, value: raw }); } catch (_) {}
        }
        return 'off';
    }
    function isDebugSurfaceEnabled(options) {
        return getDebugSurfaceSetting(options) === 'on';
    }

    // v0.7.7 (#13): 민감 데이터 마스킹.
    // 에러 메시지가 toast/배치 로그/스크린샷으로 새어나갈 때 응답 본문을 그대로 노출하지 않는다.
    // - 기본: { length, hash, head: 첫 N자 } 요약 문자열 반환
    // - verbose 모드(LOG_RANK >= 4): 원문 그대로 반환 (디버깅용)
    // hash는 의존성 없이 빠른 djb2 32bit hex (식별/대조용, 보안용 아님)
    function maskSensitive(value, { headChars = 80, force = false } = {}) {
        if (value == null) return '<null>';
        const s = typeof value === 'string' ? value : (() => {
            try { return JSON.stringify(value); } catch { return String(value); }
        })();
        if (!force && LOG_RANK >= 4) return s; // verbose: 그대로
        const len = s.length;
        let h = 5381;
        for (let i = 0; i < len; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
        const hex = (h >>> 0).toString(16).padStart(8, '0');
        const head = s.slice(0, headChars).replace(/\s+/g, ' ').trim();
        const ellipsis = len > headChars ? '…' : '';
        return `len=${len} hash=${hex} head="${head}${ellipsis}"`;
    }
    // 사용자가 콘솔에서 즉시 토글 — window.tmsLog('verbose') / 'silent' 등
    // v0.8.10: debug surface gate — getDebugSurfaceSetting()이 on/off만 인정한다.
    //   window에 노출. 일반 사용자에게는 숨겼다가 진단 필요할 때만 열어주는 패턴.
    try {
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsLog = function (level) {
                if (level && LOG_LEVEL_RANK[level] != null) {
                    try { localStorage.setItem('tms_workflow_log_level', level); } catch {}
                    LOG_RANK = LOG_LEVEL_RANK[level];
                    console.log(LOG_TAG, `log level → ${level}`);
                } else {
                    console.log(LOG_TAG, `current level rank=${LOG_RANK}, choices: silent/error/warn/info/verbose`);
                }
            };
        }
    } catch {}
