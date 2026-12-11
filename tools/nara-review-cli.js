#!/usr/bin/env node
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const PORT = 17843;
const normalize = s => s.replace(/\r\n?/g, '\n');
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function string(value, name, max = 100000) {
  if (typeof value !== 'string' || value.length > max) fail(`Invalid ${name}`);
  return value;
}
function readJobs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(n => n.endsWith('.json') && uuid.test(n.slice(0, -5)))
    .map(n => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
function save(dir, job) {
  const file = path.join(dir, job.id + '.json');
  fs.writeFileSync(file + '.tmp', JSON.stringify(job, null, 2), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}
function publicJob(job) { const { token, ...rest } = job; return rest; }
function createReceiver(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return http.createServer(async (req, res) => {
    const reply = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
    try {
      // No CORS preflight support. Only the explicitly granted userscripts/CLI may call.
      if (req.headers['x-local-client'] !== 'userscript') fail('Missing client header', 403);
      if (req.headers.origin && !['https://tms.skyunion.net', 'https://nara-speller.co.kr'].includes(req.headers.origin)) fail('Origin rejected', 403);
      if (!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host || '')) fail('Host rejected', 403);
      const url = new URL(req.url, 'http://127.0.0.1');
      let body = {};
      if (req.method === 'POST') {
        let bytes = 0, chunks = [];
        for await (const chunk of req) { bytes += chunk.length; if (bytes > 1024 * 1024) fail('Payload too large', 413); chunks.push(chunk); }
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { fail('Invalid JSON'); }
      }
      if (req.method === 'POST' && url.pathname === '/jobs') {
        const record = {};
        for (const field of ['projectId', 'fileId', 'languageId', 'segmentId', 'segmentNumber', 'displayIndex']) record[field] = string(body[field], field, 200);
        if (!record.fileId || !record.segmentId || !record.segmentNumber) fail('Missing segment identity');
        record.source = string(body.source, 'source');
        record.translation = string(body.translation, 'translation');
        if (!record.translation.trim()) fail('Empty translation');
        const job = { ...record, schemaVersion: 1, id: crypto.randomUUID(), token: crypto.randomBytes(32).toString('hex'), createdAt: new Date().toISOString(), status: 'pending', result: null };
        save(dir, job); reply(201, { id: job.id, token: job.token }); return;
      }
      const match = url.pathname.match(/^\/jobs\/([a-f0-9-]+)(\/result)?$/);
      if (!match || !uuid.test(match[1])) fail('Not found', 404);
      const file = path.join(dir, match[1] + '.json');
      if (!fs.existsSync(file)) fail('Not found', 404);
      const job = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (url.searchParams.get('token') !== job.token) fail('Invalid job token', 403);
      if (req.method === 'GET' && !match[2]) { reply(200, publicJob(job)); return; }
      if (req.method !== 'POST' || !match[2]) fail('Not found', 404);
      if (!['complete', 'check_failed', 'collection_failed'].includes(body.status)) fail('Invalid result status');
      let result;
      if (body.status === 'complete') {
        const checkedText = string(body.checkedText, 'checkedText');
        if (normalize(checkedText) !== normalize(job.translation)) fail('검사 문장과 저장된 번역문이 다릅니다. 부분 결과는 완료로 저장하지 않습니다.', 409);
        if (!Array.isArray(body.errors) || body.errors.length > 2000 || body.errorCount !== body.errors.length) fail('Error count mismatch');
        const errors = body.errors.map(e => {
          const original = string(e.original, 'original');
          if (!original || !checkedText.includes(original)) fail('Error text missing from checked text');
          if (!Array.isArray(e.suggestions) || e.suggestions.length > 100) fail('Invalid suggestions');
          return { original, suggestions: e.suggestions.map(s => string(s, 'suggestion')), help: string(e.help, 'help') };
        });
        result = { checkedText, errorCount: errors.length, errors };
      } else result = { message: string(body.message, 'message', 2000) };
      if (job.status === 'complete') {
        if (body.status !== 'complete' || JSON.stringify(job.result) !== JSON.stringify(result)) fail('Completed result is immutable', 409);
        reply(200, { id: job.id, status: job.status }); return;
      }
      job.status = body.status; job.result = result; job.updatedAt = new Date().toISOString();
      save(dir, job); reply(200, { id: job.id, status: job.status });
    } catch (error) { reply(error.status || 500, { error: error.status ? error.message : 'Local storage error' }); }
  });
}
function resultText(job) {
  if (job.status === 'pending') return '검사 대기/결과 미수집';
  if (job.status !== 'complete') return `${job.status === 'check_failed' ? '검사 실패' : '결과 수집 실패'}: ${job.result?.message || ''}`;
  if (!job.result.errors.length) return '지적 없음';
  return job.result.errors.map(e => `${e.original} → ${e.suggestions.join(' / ')}${e.help ? ' · ' + e.help : ''}`).join('\n');
}
function render(jobs, format = 'md') {
  if (format === 'json') return JSON.stringify(jobs.map(publicJob), null, 2) + '\n';
  const rows = [['파일 ID', '세그먼트 번호', '원문', '번역문 — 검사 당시', '맞춤법 검사 결과', '검사 ID'],
    ...jobs.map(j => [j.fileId, j.segmentNumber, j.source, j.translation, resultText(j), j.id])];
  if (format === 'csv') {
    // Formula-safe spreadsheet cells; JSON preserves exact original strings.
    const cell = s => '"' + (/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"';
    return '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  if (format !== 'md') fail('format must be md, csv or json');
  const cell = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\|/g, '&#124;').replace(/\r\n?|\n/g, '<br>');
  return rows.map((row, i) => '| ' + row.map(cell).join(' | ') + ' |' + (i === 0 ? '\n| ' + row.map(() => '---').join(' | ') + ' |' : '')).join('\n') + '\n';
}
function main(args) {
  const command = args.shift();
  if (!['serve', 'report'].includes(command)) { console.log('node tools/nara-review-cli.js serve --data-dir <folder>\nnode tools/nara-review-cli.js report --data-dir <folder> [--format md|csv|json] [--file-id ID] [--out file]'); return; }
  const opts = {};
  while (args.length) { const key = args.shift(); if (!['--data-dir', '--format', '--file-id', '--out'].includes(key) || !args.length) fail(`Invalid argument ${key}`); opts[key] = args.shift(); }
  if (!opts['--data-dir']) fail('--data-dir is required');
  const dir = path.resolve(opts['--data-dir']);
  if (command === 'serve') {
    const server = createReceiver(dir);
    server.on('error', error => { console.error(error.message); process.exitCode = 1; });
    server.listen(PORT, '127.0.0.1', () => console.log(`Nara review receiver: http://127.0.0.1:${PORT}\nData: ${dir}\nStop: Ctrl+C`));
  } else {
    let jobs = readJobs(dir);
    if (opts['--file-id']) jobs = jobs.filter(j => j.fileId === opts['--file-id']);
    const output = render(jobs, opts['--format'] || 'md');
    if (opts['--out']) fs.writeFileSync(path.resolve(opts['--out']), output, { flag: 'wx' });
    else process.stdout.write(output);
  }
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { createReceiver, readJobs, render, PORT };
