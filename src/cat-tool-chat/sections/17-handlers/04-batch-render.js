    function getPreservationWarningEntries(warnings) {
        if (!warnings) return [];
        const specs = [
            { key: 'escapedTagMismatch', label: 'escaped tag' },
            { key: 'urlMismatch', label: 'URL' },
            { key: 'numberSequenceMismatch', label: '숫자' },
        ];
        const entries = [];
        for (const spec of specs) {
            for (const item of (warnings[spec.key] || [])) {
                entries.push({ ...item, label: spec.label });
            }
        }
        return entries;
    }

    function collectPreservationWarningIds(warnings) {
        const ids = new Set();
        for (const item of getPreservationWarningEntries(warnings)) ids.add(normalizeId(item.id));
        return ids;
    }

    function formatPreservationWarningDetails(warnings, id) {
        const targetId = normalizeId(id);
        const parts = getPreservationWarningEntries(warnings)
            .filter(item => normalizeId(item.id) === targetId)
            .map(item => {
                const expected = (item.expected || []).join(' → ') || '없음';
                const actual = (item.actual || []).join(' → ') || '없음';
                return `${item.label} 예상: ${expected} / 실제: ${actual}`;
            });
        return parts.join(' | ') || '보존 토큰 차이';
    }

    function getBatchValidationPhaseMeta(phaseKey) {
        const key = String(phaseKey || '');
        return {
            phase1: { key: 'phase1', label: phaseKeyDisplayLabel('phase1'), listKey: 'groups' },
            phase2: { key: 'phase2', label: phaseKeyDisplayLabel('phase2'), listKey: 'translations' },
            phase3: { key: 'phase3', label: phaseKeyDisplayLabel('phase3'), listKey: 'revisions' },
        }[key] || { key, label: phaseKeyDisplayLabel(key), listKey: '' };
    }

    function phaseTagToValidationKey(phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return 'phase1';
        if (phaseTag === PHASE_TAGS.PHASE2) return 'phase2';
        if (phaseTag === PHASE_TAGS.PHASE3) return 'phase3';
        return '';
    }

    function getPhaseResultForValidationKey(run, phaseKey) {
        if (!run) return null;
        if (phaseKey === 'phase1') return run.phase1 || null;
        if (phaseKey === 'phase2') return run.phase2 || null;
        if (phaseKey === 'phase3') return run.phase3 || null;
        return null;
    }

    function collectPhaseIdLocations(phaseKey, parsed) {
        const locations = new Map();
        const add = (id, label) => {
            const key = String(normalizeId(id));
            if (!key) return;
            const bucket = locations.get(key) || [];
            bucket.push(label);
            locations.set(key, bucket);
        };

        if (phaseKey === 'phase1') {
            const groups = Array.isArray(parsed?.groups) ? parsed.groups : [];
            groups.forEach((group, groupIndex) => {
                const gid = String(group?.gid || `G${groupIndex + 1}`);
                (Array.isArray(group?.ids) ? group.ids : []).forEach((id, idIndex) => {
                    add(id, `${gid}#${idIndex + 1}`);
                });
            });
        } else if (phaseKey === 'phase2') {
            const rows = Array.isArray(parsed?.translations) ? parsed.translations : [];
            rows.forEach((item, index) => {
                const base = item?.gid ? String(item.gid) : 'row';
                add(item?.id, `${base}#${index + 1}`);
            });
        } else if (phaseKey === 'phase3') {
            const rows = Array.isArray(parsed?.revisions) ? parsed.revisions : [];
            rows.forEach((item, index) => {
                const base = item?.gid ? String(item.gid) : 'row';
                add(item?.id, `${base}#${index + 1}`);
            });
        }
        return locations;
    }

    function countValidationIds(ids) {
        const order = [];
        const counts = new Map();
        for (const raw of (Array.isArray(ids) ? ids : [])) {
            const id = normalizeId(raw);
            const key = String(id);
            if (!counts.has(key)) order.push(id);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        return { order, counts };
    }

    function buildCoverageDiagnosticItems(ids, locationMap, options = {}) {
        const { order, counts } = countValidationIds(ids);
        return order.map(id => {
            const locations = locationMap.get(String(normalizeId(id))) || [];
            const counted = counts.get(String(normalizeId(id))) || 1;
            return {
                id,
                count: options.countLocations && locations.length ? locations.length : counted,
                locations,
            };
        });
    }

    function pushDiagnosticSection(sections, key, title, items) {
        const clean = (items || []).filter(Boolean);
        if (!clean.length) return;
        sections.push({ key, title, items: clean });
    }

    function buildSchemaDiagnosticItems(validation) {
        const items = [];
        for (const group of (validation?.invalidGroups || [])) {
            items.push({ text: `그룹 스키마 오류: ${group.gid || `index ${group.index}`}` });
        }
        if (validation?.groupsCount === 0) items.push({ text: '그룹이 0개입니다.' });
        if (validation && validation.knownCategoryIdsCount === 0) items.push({ text: '유효한 활성 카테고리 ID가 없습니다.' });
        for (const item of (validation?.wrongGroups || [])) {
            items.push({ text: `그룹 ID 불일치: #${item.id} expected=${item.expected ?? '-'} actual=${item.actual ?? '-'}` });
        }
        for (const item of (validation?.invalidTranslationType || [])) {
            items.push({ text: `번역 타입 오류: #${item.id}` });
        }
        for (const item of (validation?.emptyTranslations || [])) {
            items.push({ text: `빈 번역: #${item.id}` });
        }
        for (const item of (validation?.missingPlaceholders || [])) {
            items.push({ text: `플레이스홀더 누락: #${item.id || '?'}` });
        }
        for (const item of (validation?.extraPlaceholders || [])) {
            items.push({ text: `플레이스홀더 추가: #${item.id || '?'}` });
        }
        for (const item of (validation?.hanjaLike || [])) {
            items.push({ text: `한자 잔존: #${item.id || item}` });
        }
        for (const item of (validation?.missingTField || [])) {
            items.push({ text: `t 필드 누락: #${item.id || '?'}` });
        }
        for (const item of (validation?.invalidTType || [])) {
            items.push({ text: `t 타입 오류: #${item.id || '?'}` });
        }
        for (const item of (validation?.invalidReasons || [])) {
            items.push({ text: `reason 오류: #${item.id || item}` });
        }
        for (const item of (validation?.emptyFinals || [])) {
            items.push({ text: `빈 최종안: #${item.id || item}` });
        }
        return items;
    }

    function buildBatchValidationDiagnostics(phaseKey, phaseResult) {
        const validation = phaseResult?.validation;
        if (!validation || validation.ok) return null;
        const meta = getBatchValidationPhaseMeta(phaseKey);
        const coverage = validation.coverage || null;
        const locations = collectPhaseIdLocations(meta.key, phaseResult?.parsed);
        const sections = [];

        if (coverage) {
            pushDiagnosticSection(
                sections,
                'missing',
                '누락 ID',
                buildCoverageDiagnosticItems(coverage.missing, locations)
            );
            pushDiagnosticSection(
                sections,
                'extra',
                '외부 ID',
                buildCoverageDiagnosticItems(coverage.extra, locations)
            );
            pushDiagnosticSection(
                sections,
                'duplicates',
                '중복 ID',
                buildCoverageDiagnosticItems(coverage.duplicates, locations, { countLocations: true })
            );
        }

        pushDiagnosticSection(sections, 'schema', '스키마 문제', buildSchemaDiagnosticItems(validation));

        const issues = summarizeValidationIssues(validation);
        const counts = coverage ? ` (${coverage.actualCount}/${coverage.expectedCount})` : '';
        return {
            ok: false,
            phaseKey: meta.key,
            label: meta.label,
            summary: `${meta.label} 검증 실패${counts}${issues.length ? ` - ${issues.join(', ')}` : ''}`,
            sections,
        };
    }

    function buildSavedResultShapeDiagnostic(run) {
        const issue = run?.lastPhaseIssue;
        if (!issue || issue.kind !== 'saved_result_shape') return null;
        const phaseKey = phaseTagToValidationKey(issue.phaseTag);
        if (!phaseKey) return null;
        const meta = getBatchValidationPhaseMeta(phaseKey);
        const sections = [];
        const structureItems = [];
        if (issue.message) structureItems.push({ text: issue.message });
        for (const detail of (issue.details || [])) {
            structureItems.push({ text: String(detail) });
        }
        if (issue.shapeSummary) structureItems.push({ text: `저장본 요약: ${issue.shapeSummary}` });
        pushDiagnosticSection(sections, 'structure', '저장본 구조', structureItems);
        pushDiagnosticSection(sections, 'next', '권장 조치', [
            { text: issue.recommendation || '같은 Phase를 재실행하고, 큰 배치라면 더 작은 범위로 나누어 재시도하세요.' },
        ]);
        return {
            ok: false,
            kind: 'saved_result_shape',
            phaseKey: meta.key,
            label: meta.label,
            summary: `${meta.label} 저장본 구조 오류${issue.details?.length ? ` - ${issue.details.join(', ')}` : ''}`,
            sections,
        };
    }

    function buildBatchValidationDiagnosticsForRun(run) {
        if (!run) return [];
        const validationDiagnostics = ['phase1', 'phase2', 'phase3']
            .map(key => buildBatchValidationDiagnostics(key, getPhaseResultForValidationKey(run, key)))
            .filter(Boolean);
        const shapeDiagnostic = buildSavedResultShapeDiagnostic(run);
        if (!shapeDiagnostic) return validationDiagnostics;
        return validationDiagnostics.some(item => item.phaseKey === shapeDiagnostic.phaseKey)
            ? validationDiagnostics
            : validationDiagnostics.concat(shapeDiagnostic);
    }

    function formatBatchValidationDiagnosticReport(diagnostic) {
        if (!diagnostic) return '';
        const lines = [`# ${diagnostic.summary || `${diagnostic.label || 'Phase'} 검증 실패`}`];
        for (const section of (diagnostic.sections || [])) {
            lines.push('', `## ${section.title}`);
            for (const item of (section.items || [])) {
                if (item.text) {
                    lines.push(`- ${item.text}`);
                    continue;
                }
                const count = Number(item.count) > 1 ? ` x${item.count}` : '';
                const loc = item.locations?.length ? ` @ ${item.locations.join(', ')}` : '';
                lines.push(`- ${item.id}${count}${loc}`);
            }
        }
        return lines.join('\n');
    }

    function summarizeValidationIssues(validation) {
        if (!validation) return [];
        const tokens = [];
        const c = validation.coverage;
        if (c && !c.ok) {
            if (c.missing?.length) tokens.push(`누락 ${c.missing.length}`);
            if (c.extra?.length) tokens.push(`추가 ${c.extra.length}`);
            if (c.duplicates?.length) tokens.push(`중복 ${c.duplicates.length}`);
        }
        // Phase 1 전용
        if (validation.invalidGroups?.length) {
            tokens.push(`그룹 스키마 ${validation.invalidGroups.length}`);
        }
        if (validation.groupsCount === 0) tokens.push('그룹 0');
        // Phase 2 / 3 공용
        if (validation.wrongGroups?.length) tokens.push(`그룹ID 불일치 ${validation.wrongGroups.length}`);
        if (validation.invalidTranslationType?.length) tokens.push(`번역타입 ${validation.invalidTranslationType.length}`);
        if (validation.emptyTranslations?.length) tokens.push(`빈 번역 ${validation.emptyTranslations.length}`);
        if (validation.missingPlaceholders?.length) tokens.push(`플레이스홀더 누락 ${validation.missingPlaceholders.length}`);
        // extra placeholder 게이트 사유도 요약에 노출해 경고 원인을 한눈에 확인한다.
        if (validation.extraPlaceholders?.length) tokens.push(`플레이스홀더 추가 ${validation.extraPlaceholders.length}`);
        if (validation.hanjaLike?.length) tokens.push(`한자 잔존 ${validation.hanjaLike.length}`);
        // TB 누락은 warn-only라 ok를 막지 않으므로 요약 칩으로 별도 노출한다.
        if (validation.tbMissing?.length) tokens.push(`TB 누락 ${validation.tbMissing.length}`);
        // Phase 3 전용
        if (validation.missingTField?.length) tokens.push(`t 필드 ${validation.missingTField.length}`);
        if (validation.invalidTType?.length) tokens.push(`t 타입 ${validation.invalidTType.length}`);
        if (validation.invalidReasons?.length) tokens.push(`reason ${validation.invalidReasons.length}`);
        if (validation.emptyFinals?.length) tokens.push(`빈 최종 ${validation.emptyFinals.length}`);
        return tokens;
    }

    function formatPhaseValidation(validation) {
        if (!validation) return '대기';
        const c = validation.coverage;
        if (validation.ok) {
            return c ? `OK (${c.actualCount}/${c.expectedCount})` : 'OK';
        }
        const issues = summarizeValidationIssues(validation);
        const issueStr = issues.length ? ` — ${issues.join(', ')}` : '';
        const counts = c ? ` (${c.actualCount}/${c.expectedCount})` : '';
        return `주의 필요${counts}${issueStr}`;
    }

    // 배치 패널 카드용 요약 통계 — 순수 함수, run만 보고 집계
    // 반환 구조:
    //   { segments, phase2:{state,actual,expected}, phase3:{state,changed,kept,total},
    //     warns:{charLimit,order,tb,total}, applied:{count,drifted,unknown}, lastError }
    function buildBatchSummaryStats(run) {
        if (!run) return null;
        const segments = (run.segments || []).length;
        // Phase2
        const phase2Validation = run.phase2?.validation;
        const phase2Summary = { state: 'pending', actual: 0, expected: 0 };
        if (phase2Validation) {
            const cov = phase2Validation.coverage || {};
            phase2Summary.actual = cov.actualCount || 0;
            phase2Summary.expected = cov.expectedCount || 0;
            phase2Summary.state = phase2Validation.ok ? 'ok' : 'fail';
        }
        // Phase3
        const phase3Validation = run.phase3?.validation;
        const revisions = run.phase3?.parsed?.revisions || [];
        const changed = revisions.filter(r => r.t !== null && r.t !== undefined).length;
        const kept = revisions.length - changed;
        const phase3Summary = {
            state: phase3Validation ? (phase3Validation.ok ? 'ok' : 'fail') : 'pending',
            changed, kept, total: revisions.length,
        };
        // warn-only (유효한 Phase3만 우선, 실패한 Phase3면 실제 렌더 기준인 Phase2 폴백)
        const warnSrc = (phase3Validation?.ok && phase3Validation?.warnings ? phase3Validation : (run.phase2?.validation || {})).warnings || {};
        const preserveWarningIds = collectPreservationWarningIds(warnSrc);
        const warns = {
            charLimit: (warnSrc.charLimitOver || []).length,
            order: (warnSrc.placeholderOrderMismatch || []).length,
            tb: (warnSrc.tbTermsMissed || []).length,
            preserve: preserveWarningIds.size,
        };
        warns.total = warns.charLimit + warns.order + warns.tb + warns.preserve;
        return { segments, phase2: phase2Summary, phase3: phase3Summary, warns, lastError: run.lastError || null };
    }

    function renderBatchRun() {
        if (!modalEl) return;
        const run = batchRun || restoreActiveBatchRun();
        if (run && !batchRun) batchRun = run;

        const statusEl = $('.tw-batch-status', modalEl);
        const warningEl = $('.tw-batch-warning', modalEl);
        const segmentsEl = $('.tw-batch-segments', modalEl); // overlay body
        const segmentsBtn = $('.tw-btn-show-segments', modalEl);
        if (!statusEl || !warningEl || !segmentsEl) return;

        if (!run) {
            statusEl.textContent = '대기 중';
            warningEl.textContent = '';
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
            if (segmentsBtn) {
                segmentsBtn.disabled = true;
                segmentsBtn.textContent = '📋 수집 세그먼트 보기';
            }
            renderBatchRunHeader(null);
            renderBatchPhaseStepper(null);
            renderBatchSummaryCards(null);
            renderBatchValidationPanel(null);
            renderBatchConfigRow(null);
            updateBatchButtons(null);
            renderBatchTimeline(null);
            renderLogOutput();
            requestReviewRender('batch-run-render');
            return;
        }

        statusEl.textContent = BATCH_STATUS_LABELS[run.status] || run.status || '대기 중';

        renderBatchRunHeader(run);
        renderBatchPhaseStepper(run);
        renderBatchSummaryCards(run);
        renderBatchValidationPanel(run);
        renderBatchConfigRow(run);

        warningEl.textContent = run.storageStringId
            ? `주의: Phase 실행 결과는 storageStringId ${run.storageStringId}의 번역 칸에 저장됩니다. 테스트 후 수동 정리가 필요해요.`
            : '';

        const segCount = run.segments?.length || 0;
        if (segmentsBtn) {
            segmentsBtn.disabled = segCount === 0;
            segmentsBtn.textContent = segCount > 0
                ? `📋 수집 세그먼트 보기 (${segCount}개)`
                : '📋 수집 세그먼트 보기';
        }
        if (segCount) {
            const preview = run.segments.map(seg => {
                const text = String(seg.origin_string || '').replace(/\s+/g, ' ').slice(0, 200);
                return `<div><b>#${escapeHtml(seg.id)}</b> ${escapeHtml(text)}</div>`;
            }).join('');
            segmentsEl.innerHTML = preview;
        } else {
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
        }

        updateBatchButtons(run);
        renderBatchTimeline(run);
        renderLogOutput();
        requestReviewRender('batch-run-render');
    }

    // 배치 run 설정 줄에 수집 시각을 짧게 표시한다.
    function formatBatchCollectedAt(value) {
        if (!value) return '';
        try {
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) throw new Error('invalid date');
            return date.toLocaleTimeString('ko-KR', { hour12: false });
        } catch (_) {
            return String(value).slice(0, 19).replace('T', ' ');
        }
    }

    // 사용 모델 미니 표시. 배치 활성 프롬프트 대신 Phase 슬롯 기준만 보여준다.
    function renderBatchConfigRow(run) {
        const el = $('.tw-batch-config-row', modalEl);
        if (!el) return;
        const model = (run && run.model) || (typeof getSelectedModel === 'function' ? getSelectedModel() : '');
        const items = [];
        if (model) items.push({ k: '모델', v: String(model) });
        if (run) {
            items.push({ k: '파일', v: `proj ${run.projectId || '?'} / file ${run.fileId || '?'} / lang ${run.languageId || '?'}` });
            if (run.page || run.pageSize) items.push({ k: '페이지', v: `${run.page || '?'} / ${run.pageSize || '?'}` });
            if (run.createdAt) items.push({ k: '수집', v: formatBatchCollectedAt(run.createdAt) });
        }
        if (!items.length) { el.innerHTML = ''; return; }
        el.innerHTML = items.map(it => `
            <span class="tw-batch-config-item" title="${escapeHtml(it.k)}: ${escapeHtml(it.v)}">
                <span class="tw-batch-config-key">${escapeHtml(it.k)}</span>
                <span class="tw-batch-config-val">${escapeHtml(it.v)}</span>
            </span>
        `).join('');
    }

    function renderBatchValidationDetailsHtml(diagnostic) {
        if (!diagnostic?.sections?.length) {
            return '<div class="tw-batch-validation-note">상세 항목이 없습니다. JSON/로그 탭에서 원문 validation을 확인하세요.</div>';
        }
        return `<div class="tw-batch-validation-details">
            ${diagnostic.sections.map(section => `
                <div class="tw-batch-validation-section">
                    <div class="tw-batch-validation-section-title">${escapeHtml(section.title)}</div>
                    ${(section.items || []).map(item => {
                        if (item.text) {
                            return `<div class="tw-batch-validation-item">- ${escapeHtml(item.text)}</div>`;
                        }
                        const count = Number(item.count) > 1 ? ` x${item.count}` : '';
                        const loc = item.locations?.length ? ` @ ${item.locations.join(', ')}` : '';
                        return `<div class="tw-batch-validation-item">- ${escapeHtml(String(item.id))}${escapeHtml(count)}${escapeHtml(loc)}</div>`;
                    }).join('')}
                </div>
            `).join('')}
        </div>`;
    }

    function renderBatchValidationProcedureHtml(diagnostic) {
        const label = diagnostic?.label || 'Phase';
        const summary = diagnostic?.summary || `${label} 검증 실패`;
        if (diagnostic?.kind === 'saved_result_shape') {
            return `<div class="tw-batch-validation-procedure">
                <div class="tw-batch-validation-procedure-title">${escapeHtml(label)} 저장본 구조 확인 중</div>
                <div class="tw-batch-validation-procedure-step">1. 저장본이 Phase JSON 객체인지 확인합니다. 현재 진단: ${escapeHtml(summary)}</div>
                <div class="tw-batch-validation-procedure-step">2. JSON/로그 탭에서 같은 Phase의 결과 조회 로그와 저장본 구조 요약을 확인합니다.</div>
                <div class="tw-batch-validation-procedure-step">3. 큰 배치에서 JSON 계약이 깨졌다면 같은 Phase 재실행 또는 작은 배치 분할을 검토합니다.</div>
                <div class="tw-batch-validation-note">이 버튼은 자동 수정이나 LLM 재호출을 하지 않습니다. 구조 오류 확인 절차를 시작했다는 기록만 남깁니다.</div>
            </div>`;
        }
        return `<div class="tw-batch-validation-procedure">
            <div class="tw-batch-validation-procedure-title">${escapeHtml(label)} 검증 절차 진행 중</div>
            <div class="tw-batch-validation-procedure-step">1. 문제 ID와 위치를 확인합니다. 현재 진단: ${escapeHtml(summary)}</div>
            <div class="tw-batch-validation-procedure-step">2. JSON/로그 탭에서 같은 Phase의 결과 조회 로그와 저장본 구조를 확인합니다.</div>
            <div class="tw-batch-validation-procedure-step">3. 외부 ID, 중복 ID, 누락 ID가 모델 출력 문제인지 확인한 뒤 같은 Phase 재실행 또는 별도 검토로 처리합니다.</div>
            <div class="tw-batch-validation-note">이 버튼은 자동 수정이나 LLM 재호출을 하지 않습니다. 작업자가 확인 절차를 명시적으로 시작했다는 기록만 남깁니다.</div>
        </div>`;
    }

    function renderBatchValidationPanel(run) {
        if (!modalEl) return;
        const el = $('.tw-batch-validation-panel', modalEl);
        if (!el) return;
        const diagnostics = buildBatchValidationDiagnosticsForRun(run);
        if (!diagnostics.length) {
            el.classList.add('tw-hidden');
            el.innerHTML = '';
            batchValidationView.expanded = false;
            batchValidationView.procedurePhaseKey = '';
            return;
        }

        el.classList.remove('tw-hidden');
        const expanded = !!batchValidationView.expanded;
        el.innerHTML = diagnostics.map(diagnostic => {
            const procedureActive = batchValidationView.procedurePhaseKey === diagnostic.phaseKey;
            return `
            <div class="tw-batch-validation-card" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">
                <div class="tw-batch-validation-head">
                    <div class="tw-batch-validation-title">${escapeHtml(diagnostic.label)} 확인 필요</div>
                    <div class="tw-batch-validation-summary">${escapeHtml(diagnostic.summary)}</div>
                </div>
                <div class="tw-batch-validation-actions">
                    <button type="button" class="tw-btn tw-btn-primary tw-btn-validation-start" data-validation-action="start" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">${procedureActive ? '검증 절차 진행 중' : '검증 절차 시작'}</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-toggle" data-validation-action="toggle" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">${expanded ? '문제 ID 접기' : '문제 ID 보기'}</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-copy" data-validation-action="copy" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">검증 리포트 복사</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-log" data-validation-action="log" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">로그에서 보기</button>
                </div>
                ${expanded ? renderBatchValidationDetailsHtml(diagnostic) : '<div class="tw-batch-validation-note">자동 수정하지 않습니다. 문제 ID를 확인한 뒤 재실행 또는 별도 검토로 처리하세요.</div>'}
                ${procedureActive ? renderBatchValidationProcedureHtml(diagnostic) : ''}
            </div>
        `;
        }).join('');
    }

    function getCurrentBatchValidationDiagnostic(phaseKey) {
        const key = String(phaseKey || '');
        const run = batchRun || restoreActiveBatchRun();
        return buildBatchValidationDiagnosticsForRun(run).find(item => item.phaseKey === key) || null;
    }

    async function copyTextToClipboard(text) {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard API unavailable');
        await navigator.clipboard.writeText(text);
    }

    async function onBatchValidationPanelClick(e) {
        const btn = e.target.closest('[data-validation-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-validation-action');
        const phaseKey = btn.getAttribute('data-phase-key') || '';

        if (action === 'toggle') {
            batchValidationView.expanded = !batchValidationView.expanded;
            renderBatchValidationPanel(batchRun || restoreActiveBatchRun());
            return;
        }

        const diagnostic = getCurrentBatchValidationDiagnostic(phaseKey);
        if (!diagnostic) {
            toast('확인할 검증 실패 정보가 없습니다.', 'info');
            return;
        }

        if (action === 'start') {
            batchValidationView.expanded = true;
            batchValidationView.procedurePhaseKey = phaseKey;
            appendBatchLog(`검증 절차 시작: ${diagnostic.summary}`, 'warn');
            renderBatchValidationPanel(batchRun || restoreActiveBatchRun());
            renderBatchTimeline(batchRun || restoreActiveBatchRun());
            renderLogOutput();
            toast(`${diagnostic.label} 검증 절차를 시작했어요. 문제 ID를 펼쳤습니다.`, 'info', 4000);
            return;
        }

        if (action === 'copy') {
            const report = formatBatchValidationDiagnosticReport(diagnostic);
            try {
                await copyTextToClipboard(report);
                toast(`검증 리포트 복사 완료 (${report.length.toLocaleString()}자)`, 'success');
            } catch (error) {
                derror('validation report copy 실패', error);
                toast('검증 리포트 복사 실패: ' + (error?.message || error), 'error');
            }
            return;
        }

        if (action === 'log') {
            const q = diagnostic.label || phaseKeyDisplayLabel(phaseKey);
            logView.level = 'all';
            logView.query = q;
            setMainTab('logs');
            const searchInput = $('.tw-log-search', modalEl);
            const levelSelect = $('.tw-log-level', modalEl);
            if (searchInput) searchInput.value = q;
            if (levelSelect) levelSelect.value = 'all';
            renderLogOutput();
            toast(`로그 탭에서 "${q}" 항목으로 필터했어요`, 'info', 3000);
        }
    }

    function openSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.remove('tw-hidden');
    }
    function closeSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.add('tw-hidden');
    }

    // 활성 run 헤더 카드
    function renderBatchRunHeader(run) {
        const el = $('.tw-batch-run-header', modalEl);
        const subtitleEl = $('.tw-batch-meta', modalEl);
        if (!el) return;
        if (!run) {
            el.classList.add('tw-hidden');
            el.innerHTML = '';
            if (subtitleEl) subtitleEl.classList.remove('tw-hidden');
            return;
        }
        el.classList.remove('tw-hidden');
        if (subtitleEl) subtitleEl.classList.add('tw-hidden'); // run 있으면 안내 문구 숨김
        const runIdShort = String(run.runId || '').slice(-12) || '?';
        const stamp = run.updatedAt ? String(run.updatedAt).slice(0, 19).replace('T', ' ') : '';
        const overrides = (function () {
            try {
                const all = loadReviewOverrides();
                return Object.keys(all[run.runId] || {}).length;
            } catch (_) { return 0; }
        })();
        // 현재 URL의 page와 run.page가 다르면 경고 배지로 적용 대상 혼동을 막는다.
        // batchRunMatchesCurrentUrl이 page를 의도적으로 무시하므로 사용자에게 명시.
        let pageBadge = '';
        try {
            const cur = getUrlParams();
            const curPage = String(cur.page || '');
            const runPage = String(run.page || '');
            if (runPage && curPage && runPage !== curPage) {
                pageBadge = `<span class="tw-run-page-mismatch" title="이 run은 page=${escapeHtml(runPage)}에서 수집됨. 현재 URL은 page=${escapeHtml(curPage)}. 같은 file/lang이라 활성 run으로 유지되지만, 적용 대상 세그먼트가 다를 수 있습니다.">⚠ run page=${escapeHtml(runPage)} · 현재 page=${escapeHtml(curPage)}</span>`;
            }
        } catch (_) { /* URL parse 실패 — 배지 생략 */ }
        // 백업에서 복원된 run은 segments가 없어 Phase 재실행 불가.
        //   사용자에게 "결과 보관용" 임을 시각적으로 명시.
        let restoredBadge = '';
        if (run.restoredFromBackup) {
            const ra = run.restoredAt ? String(run.restoredAt).slice(0, 19).replace('T', ' ') : '';
            restoredBadge = `<span class="tw-run-restored-badge" title="이 run은 IDB 백업에서 복원되었습니다 (${escapeHtml(ra)}). segments raw가 없어 Phase 재실행은 불가하며, 결과 검토/적용만 가능합니다.\n재실행이 필요하면 같은 file/lang에서 새로 수집을 시작하세요.">📦 백업 복원 · 재실행 불가</span>`;
        }
        // currentStringId가 run.storageStringId와 다르면 쓰기 대상 경고 칩을 표시한다.
        //   Phase 결과가 항상 storageStringId 세그먼트의 번역 칸에 써지므로
        //   사용자가 "현재 세그먼트 = 쓰기 대상"으로 오해하는 걸 막는다.
        let storageBadge = '';
        try {
            const ssid = run.storageStringId ? String(run.storageStringId) : '';
            const csid = currentStringId ? String(currentStringId) : '';
            if (ssid && csid && normalizeId(ssid) !== normalizeId(csid)) {
                storageBadge = `<span class="tw-run-storage-mismatch" title="Phase 재실행 결과는 storageStringId=${escapeHtml(ssid)} 세그먼트의 번역 칸에 써집니다. 현재 보고 있는 세그먼트(${escapeHtml(csid)})가 아닙니다.">📝 쓰기 대상: ${escapeHtml(ssid)}</span>`;
            }
        } catch (_) { /* normalizeId 실패 — 배지 생략 */ }
        // Phase 1이 결정한 활성 카테고리는 read-only 칩으로 표시한다.
        //   activeCategoryIds가 비어있으면 칩 자체를 숨김.
        let categoriesBadge = '';
        try {
            const ids = Array.isArray(run.activeCategoryIds) ? run.activeCategoryIds : [];
            if (ids.length) {
                const tooltip = ids.map(id => `[${id}] ${getCategoryName(id)}`).join('\n');
                const chips = ids.map(id => `#${id}`).join(' ');
                categoriesBadge = `<span class="tw-run-categories-badge" title="${escapeHtml(tooltip)}">활성 카테고리: ${escapeHtml(chips)}</span>`;
            }
        } catch (_) { /* 배지 생략 */ }
        el.innerHTML = `
            <div class="tw-batch-run-main">
                <span class="tw-batch-run-id" title="runId: ${escapeHtml(String(run.runId || ''))}${run.label ? `\n라벨: ${escapeHtml(String(run.label))}` : ''}">${escapeHtml(run.label || runIdShort)}</span>
                <span class="tw-batch-run-stamp">${escapeHtml(stamp)}</span>
            </div>
            <div class="tw-batch-run-meta-row">
                <span class="tw-batch-run-meta">project <b>${escapeHtml(String(run.projectId || '?'))}</b></span>
                <span class="tw-batch-run-meta">file <b>${escapeHtml(String(run.fileId || '?'))}</b></span>
                <span class="tw-batch-run-meta">lang <b>${escapeHtml(String(run.languageId || '?'))}</b></span>
                <span class="tw-batch-run-meta">override <b>${overrides}</b></span>
            </div>
            <div class="tw-batch-run-badges">
                ${pageBadge}
                ${restoredBadge}
                ${storageBadge}
                ${categoriesBadge}
            </div>
        `;
    }

    // Phase stepper — 단계별 상태 시각화
    function renderBatchPhaseStepper(run) {
        const el = $('.tw-batch-stepper', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const busyStatus = run.status === 'collecting';
        const steps = [
            {
                key: 'collect', name: '수집',
                state: (run.segments && run.segments.length) ? 'done' : (busyStatus ? 'busy' : 'idle'),
                detail: run.segments?.length ? `${run.segments.length}개` : '',
            },
            {
                key: 'phase1', name: phaseKeyDisplayLabel('phase1'),
                state: phaseStateFor(run.phase1),
                detail: phaseStateDetail(run.phase1),
            },
            {
                key: 'phase2', name: phaseKeyDisplayLabel('phase2'),
                state: phaseStateFor(run.phase2),
                detail: phaseStateDetail(run.phase2),
            },
            {
                key: 'phase3', name: phaseKeyDisplayLabel('phase3'),
                state: phaseStateFor(run.phase3),
                detail: phaseStateDetail(run.phase3),
            },
        ];
        const ICON = { idle: '⭕', busy: '◐', done: '✅', warn: '⚠', fail: '❌' };
        // fail/warn step 클릭 시 로그 탭으로 이동하고 phase 이름으로 필터한다.
        const PHASE_LOG_QUERY = { collect: '수집', phase1: phaseKeyDisplayLabel('phase1'), phase2: phaseKeyDisplayLabel('phase2'), phase3: phaseKeyDisplayLabel('phase3') };
        // 현재 실행 중인 phase는 busy 상태로 표시해 중복 실행을 알아차리게 한다.
        const RUNNING_KEY_FOR_STATUS = {
            collecting: 'collect',
            phase1_running: 'phase1',
            phase2_running: 'phase2',
            phase3_running: 'phase3',
        };
        const runningKey = RUNNING_KEY_FOR_STATUS[run.status];
        el.innerHTML = steps.map(s => {
            // 현재 실행 중인 phase면 busy로 덮어쓰기 (단, 이미 done인 경우는 유지)
            if (runningKey === s.key && s.state !== 'done') {
                s.state = 'busy';
            }
            const cls = s.state === 'done' ? 'tw-step-done'
                : s.state === 'fail' ? 'tw-step-fail'
                : s.state === 'warn' ? 'tw-step-warn'
                : s.state === 'busy' ? 'tw-step-busy'
                : '';
            const actionable = (s.state === 'fail' || s.state === 'warn') && PHASE_LOG_QUERY[s.key];
            const dataAttr = actionable ? ` data-phase-key="${escapeHtml(s.key)}"` : '';
            const actionableCls = actionable ? ' tw-step-actionable' : '';
            const titleSuffix = actionable ? ' · 클릭 시 로그 탭에서 해당 phase 항목 필터' : '';
            const iconCls = s.state === 'busy' ? ' tw-batch-step-icon-spin' : '';
            return `<div class="tw-batch-step ${cls}${actionableCls}"${dataAttr} title="${escapeHtml(s.name)}: ${escapeHtml(s.state)}${titleSuffix}">
                <span class="tw-batch-step-icon${iconCls}">${ICON[s.state] || '⭕'}</span>
                <span class="tw-batch-step-name">${escapeHtml(s.name)}</span>
                ${s.detail ? `<span class="tw-batch-step-detail">${escapeHtml(s.detail)}</span>` : ''}
            </div>`;
        }).join('');
    }

    function phaseStateFor(phase) {
        if (!phase) return 'idle';
        if (phase.validation) return phase.validation.ok ? 'done' : 'fail';
        if (phase.parsed || phase.raw) return 'warn'; // 결과는 있는데 검증 미완
        return 'idle';
    }
    function phaseStateDetail(phase) {
        const c = phase?.validation?.coverage;
        if (!c) return '';
        const a = c.actualCount, e = c.expectedCount;
        if ((a == null) && (e == null)) return '';
        if (!a && !e) return ''; // 0/0은 숨김
        return `${a || 0}/${e || 0}`;
    }

    // 수집/검증 결과 카드 — 클릭 시 review 탭 필터 자동 적용
    function renderBatchSummaryCards(run) {
        const el = $('.tw-batch-summary-cards', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const stats = buildBatchSummaryStats(run);
        if (!stats) { el.innerHTML = ''; return; }

        const cards = [];
        // 세그먼트 카드 (정보용, 클릭 비활성)
        cards.push({
            cls: 'tw-summary-info',
            label: '세그먼트',
            value: `${stats.segments}개`,
            sub: stats.segments ? '수집 OK' : '미수집',
        });
        // Phase 2
        if (stats.phase2.state !== 'pending') {
            const okCls = stats.phase2.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-fail';
            cards.push({
                cls: okCls,
                label: phaseKeyDisplayLabel('phase2'),
                value: `${stats.phase2.actual}/${stats.phase2.expected}`,
                sub: stats.phase2.state === 'ok' ? '검증 통과' : '검증 실패',
            });
        }
        // Phase 3 — changed/kept 클릭 가능
        if (stats.phase3.state !== 'pending') {
            cards.push({
                cls: stats.phase3.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-warn',
                label: `${phaseKeyDisplayLabel('phase3')} 변경`,
                value: `${stats.phase3.changed}`,
                sub: `유지 ${stats.phase3.kept} · 합 ${stats.phase3.total}`,
                clickFilter: 'edited',
            });
        }
        // Warn (있을 때만)
        if (stats.warns.total > 0) {
            const warnDetails = [];
            if (stats.warns.charLimit) warnDetails.push({ value: stats.warns.charLimit, label: '길이', filter: 'warn-charlimit' });
            if (stats.warns.order) warnDetails.push({ value: stats.warns.order, label: '순서', filter: 'warn-order' });
            if (stats.warns.tb) warnDetails.push({ value: stats.warns.tb, label: '용어', filter: 'warn-tb' });
            if (stats.warns.preserve) warnDetails.push({ value: stats.warns.preserve, label: '보존', filter: 'warn-preserve' });
            // 각 warn 종류별 카드
            for (const w of warnDetails) {
                cards.push({
                    cls: 'tw-summary-warn',
                    label: `Warn ${w.label}`,
                    value: `${w.value}`,
                    sub: '클릭 → 검토 필터',
                    clickFilter: w.filter,
                });
            }
        }
        // Applied / Drift
        const driftStats = computeAppliedStats(run);
        if (driftStats.count > 0) {
            cards.push({
                cls: driftStats.drifted > 0 ? 'tw-summary-warn' : 'tw-summary-ok',
                label: 'Applied',
                value: `${driftStats.count}`,
                sub: driftStats.drifted > 0
                    ? `drift ${driftStats.drifted} · 확인불가 ${driftStats.unknown}`
                    : `drift 0`,
                clickFilter: driftStats.drifted > 0 ? 'drifted' : 'applied',
            });
        }
        // 마지막 오류
        if (stats.lastError) {
            cards.push({
                cls: 'tw-summary-fail',
                label: '마지막 오류',
                value: '❌',
                sub: String(stats.lastError).slice(0, 80),
            });
        }
        el.innerHTML = cards.map(c => `
            <div class="tw-summary-card ${c.cls} ${c.clickFilter ? 'tw-summary-clickable' : ''}"
                 ${c.clickFilter ? `data-jump-filter="${escapeHtml(c.clickFilter)}"` : ''}
                 ${c.clickFilter ? `title="검토 탭으로 이동하고 필터 '${escapeHtml(c.clickFilter)}' 적용"` : ''}>
                <div class="tw-summary-label">${escapeHtml(c.label)}</div>
                <div class="tw-summary-value">${escapeHtml(c.value)}</div>
                ${c.sub ? `<div class="tw-summary-sub">${escapeHtml(c.sub)}</div>` : ''}
            </div>
        `).join('');
    }

    // 헬퍼: applied/drift 집계 (renderReviewTable의 로직 발췌, 카드용 경량 버전)
    function computeAppliedStats(run) {
        const out = { count: 0, drifted: 0, unknown: 0 };
        if (!run?.phase2?.parsed?.translations) return out;
        const segmentById = new Map((run.segments || []).map(seg => [normalizeId(seg.id), seg]));
        for (const tr of run.phase2.parsed.translations) {
            const id = normalizeId(tr.id);
            const a = getAppliedFromBatch(id);
            if (!a || (run.runId && a.runId && a.runId !== run.runId)) continue;
            out.count += 1;
            const ta = findTranslationTextareaForStringId(id);
            if (ta) {
                if (getAppliedFromBatchTextState(a, ta.value) === 'drifted') out.drifted += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (getAppliedFromBatchTextState(a, cur) === 'drifted') out.drifted += 1;
                } else {
                    out.unknown += 1;
                }
            }
        }
        return out;
    }

    // 카드 클릭 → review 탭으로 이동 + 필터 적용
    function onBatchSummaryCardClick(e) {
        const card = e.target.closest('.tw-summary-card.tw-summary-clickable');
        if (!card) return;
        const filter = card.getAttribute('data-jump-filter');
        if (!filter) return;
        // 비교 모드는 끄고 필터만 적용
        reviewView.compareMode = false;
        reviewView.compareRunId = null;
        reviewView.filter = filter;
        setMainTab('review');
    }

    function renderBatchTimeline(run) {
        if (!modalEl) return;
        const timelineEl = $('.tw-batch-timeline', modalEl);
        if (!timelineEl) return;

        if (!run) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-system tw-batch-event">
    <div class="tw-msg-content">현재 페이지 수집을 누르면 배치 작업 이벤트가 여기에 대화처럼 쌓입니다.</div>
</div>`;
            return;
        }

        const logs = run.logs || [];
        if (!logs.length) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-info">
    <div class="tw-msg-role">배치 워크플로우</div>
    <div class="tw-msg-content">배치 세션이 준비되었습니다. 아래 프롬프트와 모델을 확인한 뒤 현재 페이지를 수집하세요.</div>
</div>`;
            return;
        }

        timelineEl.innerHTML = logs.map(log => {
            const type = ['success', 'warn', 'error'].includes(log.type) ? log.type : 'info';
            const time = log.at ? new Date(log.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
            const message = phaseDisplayText(log.message || '');
            return `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-${type}">
    <div class="tw-msg-role">배치 이벤트${time ? ` · ${escapeHtml(time)}` : ''}</div>
    <div class="tw-msg-content">${escapeHtml(message)}</div>
</div>`;
        }).join('');
        timelineEl.scrollTop = timelineEl.scrollHeight;
    }

    function updateBatchButtons(run) {
        if (!modalEl) return;
        const busy = run ? isBatchBusy(run.status) : false;
        const collectBtn = $('.tw-btn-batch-collect', modalEl);
        const Phase1Btn = $('.tw-btn-phase1', modalEl);
        const Phase2Btn = $('.tw-btn-phase2', modalEl);
        const Phase3Btn = $('.tw-btn-phase3', modalEl);
        const refetchBtn = $('.tw-btn-batch-refetch', modalEl);

        if (collectBtn) collectBtn.disabled = busy;
        if (Phase1Btn) Phase1Btn.disabled = busy || !run?.segments?.length;
        if (Phase2Btn) Phase2Btn.disabled = busy || !run?.phase1?.validation?.ok;
        if (Phase3Btn) Phase3Btn.disabled = busy || !run?.phase2?.validation?.ok;
        if (refetchBtn) refetchBtn.disabled = busy || !run?.storageStringId || !run?.lastExpectedPhase;
    }

    async function onBatchReset() {
        return withBatchLock('reset', async () => {
        const run = batchRun || restoreActiveBatchRun();
        if (run && isBatchBusy(run.status)) {
            toast(`실행 중인 batch run (${run.status})은 완료 후 초기화해주세요.`, 'error');
            return;
        }
        if (run) {
            const ok = await twConfirm({
                title: '배치 실행 기록 초기화',
                message: '현재 배치 실행 기록(JSON/로그/검증 상태)을 초기화할까요?\n\n이미 TMS 번역 칸에 저장된 storageStringId 결과는 삭제되지 않습니다.',
                danger: true,
            });
            if (!ok) return;
        }
        clearActiveBatchRun();
        toast('배치 실행 기록을 초기화했습니다.', 'success');
        }); // withBatchLock
    }

    function renderLogOutput() {
        if (!modalEl) return;
        const output = $('.tw-log-output', modalEl);
        if (!output) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run) {
            output.textContent = '아직 로그가 없습니다.';
            return;
        }

        // 레벨 필터/검색 적용
        const logLines = buildFilteredLogLines(run.logs, logView.level, logView.query);
        const jsonBlocks = [];
        if (run.lastError) jsonBlocks.push(`\n\n=== Last error ===\n${run.lastError}`);
        if (run.validations && Object.keys(run.validations).length) {
            jsonBlocks.push(`\n\n=== Validation object ===\n${JSON.stringify(run.validations, null, 2)}`);
        }
        if (run.phase1?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase1')} raw ===\n${run.phase1.raw}`);
        if (run.phase2?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase2')} raw ===\n${run.phase2.raw}`);
        if (run.phase3?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase3')} raw ===\n${run.phase3.raw}`);
        // verbose prompt log는 LLM에 전달한 prompt 본문 또는 redact 안내를 시간순으로 dump한다.
        const promptLog = Array.isArray(run.promptLog) ? run.promptLog : [];
        if (promptLog.length) {
            const totalBytes = promptLog.reduce((s, e) => s + (typeof e.prompt === 'string' ? e.prompt.length : 0), 0);
            jsonBlocks.push(`\n\n=== Prompt log (${promptLog.length}건, 본문 합 ${totalBytes}자) ===`);
            for (const e of promptLog) {
                const t = e.at ? new Date(e.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
                const head = `--- ${phaseDisplayLabel(e.phase)} · ${t} · model=${e.model || '-'} · attemptId=${e.attemptId || '-'} · len=${e.promptLength ?? (e.prompt || '').length}`
                    + (Array.isArray(e.activeCategoryIds) && e.activeCategoryIds.length ? ` · cats=[${e.activeCategoryIds.join(',')}]` : '')
                    + (e.promptRedacted ? ' · [redacted]' : '')
                    + ' ---';
                jsonBlocks.push(`\n\n${head}\n${e.prompt || ''}`);
            }
        }
        const totalLogs = (run.logs || []).length;
        const filterTag = (logView.level !== 'all' || logView.query)
            ? `[필터: 레벨=${logView.level}${logView.query ? `, q="${logView.query}"` : ''} → ${logLines.length}/${totalLogs}건]\n\n`
            : '';
        const body = logLines.length ? logLines.join('\n') : (totalLogs ? '(필터 결과 없음)' : '아직 로그가 없습니다.');
        output.textContent = filterTag + body + jsonBlocks.join('');
    }
