
    // ========================================================================
    // §3  Activity ring (감사 로그) — v0.7.11
    // - 메모리 ring + LS 동기화. 워크스페이스 탭에서 가시화.
    // - logActivity(category, message, meta) 로 호출. 콘솔 출력은 LOG_RANK 가드.
    // - getActivityLog() 로 최근 N개 조회 (최신이 0번 인덱스).
    // - clearActivityLog() 로 비우기.
    // - 위험 작업 (factory reset, 슬롯 복원, run/override 일괄 정리)은 반드시 logActivity 한 번 남긴다.
    // ========================================================================
    const ACTIVITY_RING_CAP = 200;
    let _activityRing = (() => {
        try {
            const raw = localStorage.getItem(LS_KEYS.ACTIVITY_LOG);
            if (!raw) return [];
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? arr.slice(0, ACTIVITY_RING_CAP) : [];
        } catch { return []; }
    })();
    let _activityPersistTimer = null;
    function _persistActivityDebounced() {
        if (_activityPersistTimer) return;
        _activityPersistTimer = setTimeout(() => {
            _activityPersistTimer = null;
            try { localStorage.setItem(LS_KEYS.ACTIVITY_LOG, JSON.stringify(_activityRing)); }
            catch (e) { try { console.warn(LOG_TAG, 'activity persist 실패', e); } catch {} }
        }, 250);
    }
    function _copyActivityMetaValue(value, seen, depth = 0) {
        if (value == null) return value;
        const type = typeof value;
        if (type === 'string' || type === 'number' || type === 'boolean') return value;
        if (type === 'bigint' || type === 'symbol' || type === 'function') return String(value);
        if (type !== 'object') return String(value);
        if (seen.has(value)) throw new Error('circular activity meta');
        if (depth >= 3) return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
        seen.add(value);
        try {
            if (Array.isArray(value)) {
                return value.slice(0, 20).map(item => _copyActivityMetaValue(item, seen, depth + 1));
            }
            const out = {};
            for (const key of Object.keys(value).slice(0, 20)) {
                const copied = _copyActivityMetaValue(value[key], seen, depth + 1);
                if (copied !== undefined) out[key] = copied;
            }
            return out;
        } finally {
            seen.delete(value);
        }
    }
    function copyActivityMeta(meta) {
        if (meta == null) return undefined;
        try { return _copyActivityMetaValue(meta, new WeakSet(), 0); }
        catch { return String(meta); }
    }
    function logActivity(category, message, meta) {
        const entry = {
            t: Date.now(),
            cat: String(category || 'misc'),
            msg: String(message || ''),
        };
        if (meta != null) {
            entry.meta = copyActivityMeta(meta);
        }
        _activityRing.unshift(entry);
        if (_activityRing.length > ACTIVITY_RING_CAP) _activityRing.length = ACTIVITY_RING_CAP;
        _persistActivityDebounced();
        // 콘솔 출력은 LOG_RANK >= info 일 때만 (warn 카테고리는 dwarn 가드 사용)
        try {
            if (entry.cat === 'error') derror(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
            else if (entry.cat === 'warn') dwarn(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
            else dinfo(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
        } catch {}
    }
    function getActivityLog() { return _activityRing.slice(); }
    function clearActivityLog() {
        _activityRing = [];
        try { localStorage.removeItem(LS_KEYS.ACTIVITY_LOG); } catch {}
    }
    // v0.7.26 (#C5-P1-18): debug surface 게이트.
    //   tmsLog/tmsWorkflow.open 같은 stable surface는 영향 없음 (사용자 docs 호환).
    // v0.7.36 (#D10-P2): opt-out → opt-in 으로 전환. 기본값에서 디버그 surface를 노출하면
    //   page script와의 prototype pollution 가능성을 키운다. 명시적으로 'on'을 설정한
    //   세션에서만 window.tmsActivity가 붙는다.
    // v0.8.10: getDebugSurfaceSetting()/isDebugSurfaceEnabled()로 on/off 판별과 오타 경고를 중앙화.
    try {
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsActivity = { get: getActivityLog, clear: clearActivityLog, log: logActivity };
        }
    } catch {}

    // v0.7.5: 자체 confirm 모달 — 브라우저 confirm()을 대체. Promise<boolean> 반환.
    // \n 줄바꿈 보존 + 모달 톤 일관성 + Esc/Enter 단축키.
    function twConfirm({ title = '확인', message = '', confirmLabel = '확인', cancelLabel = '취소', danger = false } = {}) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.className = 'tw-confirm-overlay';
            const dialog = document.createElement('div');
            dialog.className = 'tw-confirm-dialog' + (danger ? ' tw-confirm-danger' : '');
            const titleEl = document.createElement('div');
            titleEl.className = 'tw-confirm-title';
            titleEl.textContent = title;
            const msgEl = document.createElement('div');
            msgEl.className = 'tw-confirm-message';
            msgEl.textContent = message;
            const btns = document.createElement('div');
            btns.className = 'tw-confirm-buttons';
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'tw-btn tw-btn-ghost tw-confirm-cancel';
            cancelBtn.textContent = cancelLabel;
            const okBtn = document.createElement('button');
            okBtn.className = 'tw-btn ' + (danger ? 'tw-btn-danger' : 'tw-btn-primary') + ' tw-confirm-ok';
            okBtn.textContent = confirmLabel;
            btns.append(cancelBtn, okBtn);
            dialog.append(titleEl, msgEl, btns);
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);
            const shouldLetEnterPass = (target) => {
                const el = target?.nodeType === 1 ? target : target?.parentElement;
                if (!el || !dialog.contains(el)) return false;
                return !!el.closest('button, input, textarea, select, [contenteditable]');
            };
            const cleanup = (val) => {
                document.removeEventListener('keydown', onKey, true);
                overlay.remove();
                resolve(val);
            };
            const onKey = (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cleanup(false); }
                else if (e.key === 'Enter') {
                    if (shouldLetEnterPass(e.target)) return;
                    e.stopPropagation();
                    e.preventDefault();
                    cleanup(true);
                }
            };
            document.addEventListener('keydown', onKey, true);
            cancelBtn.addEventListener('click', () => cleanup(false));
            okBtn.addEventListener('click', () => cleanup(true));
            overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(false); });
            setTimeout(() => okBtn.focus(), 0);
        });
    }

    // v0.7.24 (#C3-P1-14): 부분 복원 범위 선택 다이얼로그.
    //   resolve {sessions, overrides, runs} | null (취소).
    //   counts 파라미터 (선택): { sessions, runs, overrides } 표시용.
    function twChooseRestoreScope({ slot, counts = null } = {}) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.className = 'tw-confirm-overlay';
            const dialog = document.createElement('div');
            dialog.className = 'tw-confirm-dialog tw-confirm-danger';
            const titleEl = document.createElement('div');
            titleEl.className = 'tw-confirm-title';
            titleEl.textContent = `slot ${slot} 부분 복원`;
            const msgEl = document.createElement('div');
            msgEl.className = 'tw-confirm-message';
            const cs = counts ? ` (세션 ${counts.sessions ?? '?'} · run ${counts.runs ?? '?'} · override ${counts.overrides ?? '?'})` : '';
            msgEl.innerHTML = `복원할 항목을 선택하세요${escapeHtml(cs)}.<br><br>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-sessions" checked> 세션 (sessions)</label>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-runs" checked> Batch Run (batchRuns)</label>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-overrides" checked> Override (reviewOverrides)</label>
                <div style="margin-top:8px;color:var(--tw-muted);font-size:11px;">선택한 항목만 LS에 덮어쓰며, 비선택 항목은 그대로 유지됩니다.</div>`;
            const btns = document.createElement('div');
            btns.className = 'tw-confirm-buttons';
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'tw-btn tw-btn-ghost tw-confirm-cancel';
            cancelBtn.textContent = '취소';
            const okBtn = document.createElement('button');
            okBtn.className = 'tw-btn tw-btn-danger tw-confirm-ok';
            okBtn.textContent = '복원';
            btns.append(cancelBtn, okBtn);
            dialog.append(titleEl, msgEl, btns);
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);
            const cleanup = (val) => {
                document.removeEventListener('keydown', onKey, true);
                overlay.remove();
                resolve(val);
            };
            const onKey = (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cleanup(null); }
            };
            document.addEventListener('keydown', onKey, true);
            cancelBtn.addEventListener('click', () => cleanup(null));
            okBtn.addEventListener('click', () => {
                const scope = {
                    sessions: !!dialog.querySelector('.tw-rs-sessions')?.checked,
                    runs: !!dialog.querySelector('.tw-rs-runs')?.checked,
                    overrides: !!dialog.querySelector('.tw-rs-overrides')?.checked,
                };
                if (!scope.sessions && !scope.runs && !scope.overrides) {
                    try { toast('복원할 항목을 하나 이상 선택하세요.', 'warn'); } catch {}
                    return;
                }
                cleanup(scope);
            });
            overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(null); });
            setTimeout(() => okBtn.focus(), 0);
        });
    }
