  const JOB_PREFIX = 'cat-nara-v2:job:';
  const EVENT_PREFIX = 'cat-nara-v2:event:';
  const normalizeReviewText = text => text.replace(/\r\n?/g, '\n');
  function reviewIdentity(job) {
    return JSON.stringify([job.projectId || '', job.fileId, job.languageId || '', job.segmentId]);
  }
  function compareReviewAge(a, b) { return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id); }
  async function rawBrowserReviews() {
    const keys = await GM.listValues();
    return (await Promise.all(keys.filter(key => key.startsWith(JOB_PREFIX)).map(key => GM.getValue(key, null)))).filter(Boolean);
  }
  async function deleteBrowserReviews(ids) {
    const unique = [...new Set(ids)];
    // Remove the job first so an already-open result tab cannot restore it.
    await Promise.all(unique.map(id => GM.deleteValue(JOB_PREFIX + id)));
    const prefixes = unique.map(id => EVENT_PREFIX + id + ':');
    const keys = await GM.listValues();
    await Promise.all(keys.filter(key => prefixes.some(prefix => key.startsWith(prefix))).map(key => GM.deleteValue(key)));
    return unique.length;
  }
  async function createBrowserReview(record) {
    if (!record.fileId || !record.segmentId || !record.segmentNumber || !record.translation.trim()) throw new Error('세그먼트 정보가 부족합니다.');
    const previous = (await rawBrowserReviews()).filter(job => reviewIdentity(job) === reviewIdentity(record));
    const timestamp = Math.max(Date.now(), ...previous.map(job => Date.parse(job.createdAt) + 1));
    const job = { ...record, schemaVersion: 2, id: crypto.randomUUID(), createdAt: new Date(timestamp).toISOString() };
    await GM.setValue(JOB_PREFIX + job.id, job);
    if ((await GM.getValue(JOB_PREFIX + job.id))?.id !== job.id) throw new Error('검사 기록 저장을 확인하지 못했습니다.');
    await deleteBrowserReviews(previous.filter(old => compareReviewAge(old, job) < 0).map(old => old.id));
    return job;
  }
  async function readBrowserReview(id, keys = null) {
    if (!keys) keys = await GM.listValues();
    const job = await GM.getValue(JOB_PREFIX + id, null);
    if (!job || job.id !== id) throw new Error('이 브라우저에 연결된 검사 기록이 없습니다.');
    const events = (await Promise.all(keys.filter(key => key.startsWith(EVENT_PREFIX + id + ':'))
      .map(key => GM.getValue(key, null)))).filter(Boolean)
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    // Completed snapshots dominate later failures; separate event keys prevent cross-tab lost updates.
    const event = events.find(e => e.status === 'complete') || events[events.length - 1];
    return { ...job, status: event?.status || 'pending', result: event?.result || null, updatedAt: event?.at || null };
  }
  async function saveBrowserReviewResult(id, payload) {
    const job = await readBrowserReview(id);
    if (!['complete', 'check_failed', 'collection_failed'].includes(payload.status)) throw new Error('알 수 없는 검사 상태입니다.');
    let result;
    if (payload.status === 'complete') {
      if (normalizeReviewText(payload.checkedText) !== normalizeReviewText(job.translation)) throw new Error('검사 문장과 저장한 번역문이 다릅니다.');
      if (!Array.isArray(payload.errors) || payload.errors.length !== payload.errorCount) throw new Error('오류 개수가 일치하지 않습니다.');
      for (const error of payload.errors) {
        if (!error.original || !payload.checkedText.includes(error.original) || !Array.isArray(error.suggestions) || error.suggestions.some(s => typeof s !== 'string') || typeof error.help !== 'string') throw new Error('잘못된 오류 정보입니다.');
      }
      result = { checkedText: payload.checkedText, errorCount: payload.errorCount, errors: payload.errors };
    } else result = { message: String(payload.message || '') };
    if (job.status === 'complete') {
      if (payload.status === 'complete' && JSON.stringify(job.result) !== JSON.stringify(result)) throw new Error('이미 저장된 결과와 다릅니다. 새 검사로 기록해 주세요.');
      return job;
    }
    const current = (await rawBrowserReviews()).filter(item => reviewIdentity(item) === reviewIdentity(job)).sort(compareReviewAge).at(-1);
    if (!current || current.id !== id) throw new Error('삭제되었거나 새 검사로 교체된 기록입니다.');
    const event = { id: crypto.randomUUID(), at: new Date().toISOString(), status: payload.status, result };
    const key = EVENT_PREFIX + id + ':' + event.id;
    await GM.setValue(key, event);
    if (!await GM.getValue(JOB_PREFIX + id, null)) {
      await GM.deleteValue(key);
      throw new Error('삭제되었거나 새 검사로 교체된 기록입니다.');
    }
    if ((await GM.getValue(key))?.id !== event.id) throw new Error('검사 결과 저장을 확인하지 못했습니다.');
    return readBrowserReview(id);
  }
  async function listBrowserReviews() {
    const latest = new Map();
    for (const job of await rawBrowserReviews()) {
      const identity = reviewIdentity(job), previous = latest.get(identity);
      if (!previous || compareReviewAge(previous, job) < 0) latest.set(identity, job);
    }
    const keys = await GM.listValues();
    const jobs = await Promise.all([...latest.values()].map(async job => {
      try { return await readBrowserReview(job.id, keys); }
      catch (error) { if (!await GM.getValue(JOB_PREFIX + job.id, null)) return null; throw error; }
    }));
    return jobs.filter(Boolean).sort(compareReviewAge);
  }
  function reviewStatusLabel(job) {
    if (job.status === 'complete') return job.result.errorCount ? `지적 ${job.result.errorCount}개` : '지적 없음';
    return { pending: '검사 대기/미수집', check_failed: '검사 실패', collection_failed: '결과 수집 실패' }[job.status] || job.status;
  }
  function serializeBrowserReviews(jobs, format) {
    if (format === 'json') return JSON.stringify({ schemaVersion: 2, exportedAt: new Date().toISOString(), records: jobs }, null, 2);
    if (format !== 'csv') throw new Error('지원하지 않는 내보내기 형식입니다.');
    const rows = [['파일 ID', '세그먼트 번호', '원문', '번역문 — 검사 당시', '상태', '맞춤법 검사 결과', '검사 ID', '검사 시각'], ...jobs.map(job => [
      job.fileId, job.segmentNumber, job.source, job.translation, reviewStatusLabel(job),
      job.status === 'complete' ? (job.result.errors.map(e => `${e.original} → ${e.suggestions.join(' / ')} · ${e.help}`).join('\n') || '지적 없음') : (job.result?.message || ''),
      job.id, job.createdAt,
    ])];
    const cell = value => {
      let text = String(value ?? '');
      if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    return '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
