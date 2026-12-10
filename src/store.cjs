const L = require('./i18n.cjs').t;
// 后台 SQLite 工作线程，负责实时日志入库、查询重建、分页和任务版本管理。
// Storage worker: owns SQLite access and revision-scoped incremental queries.
const { parentPort, workerData } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
require('./i18n.cjs').setLanguage(workerData.language);
const { normalizeRules, matches } = require('./core.cjs');
const db = new DatabaseSync(workerData.path);
db.exec(
  'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-8192; PRAGMA journal_size_limit=8388608; CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY, text TEXT NOT NULL, bytes INTEGER NOT NULL, matched INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS match_id ON logs(matched,id)',
);
let noteResolveToken = 0;
const findTokens = new Map();
let options = { regex: false, level: '' };
let rules = [],
  mode = 'any',
  sensitive = false,
  revision = 0,
  indexing = false,
  indexCursor = 0;
let { n: total, b: bytes } = db
  .prepare('SELECT count(*) n,coalesce(sum(bytes),0) b FROM logs')
  .get();
db.exec('UPDATE logs SET matched=0');
let matchedTotal = 0;
let evicted = 0,
  seq = Number(db.prepare('SELECT coalesce(max(id),0) n FROM logs').get().n);
const insert = db.prepare('INSERT INTO logs VALUES(?,?,?,?)');
const { FileIndex } = require('./files.cjs');
const files = new FileIndex(workerData.path + '.files');
let fileMode = false;
files.onStateChange = () => {
  if (fileMode)
    parentPort.postMessage({
      event: 'query-state',
      revision: files.revision,
      indexing: files.indexing,
    });
};
function reindex(version) {
  if (version !== revision) return;
  const rows = db
    .prepare('SELECT id,text,matched FROM logs WHERE id>? ORDER BY id LIMIT 2000')
    .all(indexCursor);
  const update = db.prepare('UPDATE logs SET matched=? WHERE id=?');
  db.exec('BEGIN');
  try {
    for (const r of rows) {
      const hit = +matches(r.text, rules, mode, sensitive, options);
      update.run(hit, r.id);
      matchedTotal += hit - r.matched;
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  if (rows.length) {
    indexCursor = rows.at(-1).id;
    setImmediate(() => {
      try {
        reindex(version);
      } catch (e) {
        indexing = false;
        parentPort.postMessage({ event: 'query-state', revision, indexing: false });
        parentPort.postMessage({ event: 'error', message: e.message });
      }
    });
  } else {
    indexing = false;
    if (!fileMode) parentPort.postMessage({ event: 'query-state', revision, indexing: false });
  }
}
parentPort.on('message', (msg) => {
  try {
    const { id } = msg;
    let type = msg.type,
      result;
    if (type === 'language') {
      require('./i18n.cjs').setLanguage(msg.language);
      parentPort.postMessage({ id, result: true });
      return;
    }
    if (type === 'clear-live-only') {
      if (fileMode) {
        parentPort.postMessage({ id, result: { revision, annotationsOnly: true } });
        return;
      }
      type = 'clear';
    }
    const emptyQuery = fileMode
      ? !files.options?.rules?.length && !(files.options?.level || files.options?.pid)
      : !rules.length && !(options.level || options.pid);
    if (
      emptyQuery &&
      ((msg.filtered && ['export-all', 'clear-range'].includes(type)) ||
        (type === 'locate' && msg.direction))
    )
      throw Error(L('text0446'));
    if (type === 'cancel-query') {
      revision++;
      rules = [];
      options = {};
      indexing = false;
      matchedTotal = 0;
      if (fileMode) files.configure({ rules: [], mode: 'any' }, revision);
      parentPort.postMessage({ id, result: { revision } });
      return;
    }
    if (type === 'note-check') {
      if (fileMode ? files.indexing : indexing) {
        parentPort.postMessage({ id, result: { deferred: true } });
        return;
      }
      require('./note-check.cjs')
        .checkNotes({
          db: fileMode ? files.db : db,
          files,
          fileMode,
          entries: msg.entries,
          includeUnknown: !!msg.includeUnknown,
          revision,
          currentRevision: () => revision,
        })
        .then((result) => parentPort.postMessage({ id, result }))
        .catch((e) => parentPort.postMessage({ id, error: e.message }));
      return;
    }
    if (type === 'note-resolve-cancel') {
      noteResolveToken++;
      parentPort.postMessage({ id, result: true });
      return;
    }
    if (type === 'note-resolve') {
      const token = ++noteResolveToken;
      if (
        fileMode &&
        files.scanning &&
        (!msg.context ||
          !files.db
            .prepare('SELECT id FROM lines WHERE file=? AND offset=?')
            .get(files.files.indexOf(msg.context.file), msg.context.offset))
      ) {
        parentPort.postMessage({ id, result: { pending: true } });
        return;
      }
      require('./note-resolve.cjs')
        .resolveNote({
          db: fileMode ? files.db : db,
          files,
          fileMode,
          key: msg.key,
          context: msg.context,
          revision,
          currentRevision: () => revision,
          cancelled: () => token !== noteResolveToken,
        })
        .then((row) => parentPort.postMessage({ id, result: row }))
        .catch((e) => parentPort.postMessage({ id, error: e.message }));
      return;
    }
    if (type === 'find-cancel') {
      findTokens.set(msg.channel, (findTokens.get(msg.channel) || 0) + 1);
      parentPort.postMessage({ id, result: true });
      return;
    }
    if (type === 'find-global') {
      const token = (findTokens.get(msg.channel) || 0) + 1;
      findTokens.set(msg.channel, token);
      const version = revision;
      require('./global-find.cjs')
        .findNearest({
          db: fileMode ? files.db : db,
          files,
          fileMode,
          ...msg,
          isIndexing: () => (fileMode ? files.indexing : indexing),
          cancelled: () => version !== revision || token !== findTokens.get(msg.channel),
        })
        .then((result) => parentPort.postMessage({ id, result: { ...result, revision: version } }))
        .catch((error) => parentPort.postMessage({ id, error: error.message }));
      return;
    }
    if (type === 'find-page') {
      require('./find.cjs')
        .findRows(msg.rows, msg.query, msg.options || {})
        .then((result) => parentPort.postMessage({ id, result }))
        .catch((error) => parentPort.postMessage({ id, error: error.message }));
      return;
    }
    if (type === 'clear-range') {
      if (fileMode) throw Error(L('text0447'));
      if (msg.revision !== revision) throw Error(L('text0448'));
      if (fileMode ? files.indexing : indexing) throw Error(L('text0449'));
      const removed = require('./clear.cjs').clearRange(
        fileMode ? files.db : db,
        fileMode ? 'lines' : 'logs',
        msg,
      );
      revision++;
      if (fileMode) {
        files.revision = revision;
        files.total = Number(files.db.prepare('SELECT count(*) n FROM lines').get().n);
        files.matchedTotal = Number(
          files.db.prepare('SELECT count(*) n FROM lines WHERE matched=1').get().n,
        );
      } else {
        const stats = db
          .prepare(
            'SELECT count(*) n,coalesce(sum(bytes),0) b,coalesce(sum(matched),0) m FROM logs',
          )
          .get();
        total = Number(stats.n);
        bytes = Number(stats.b);
        matchedTotal = Number(stats.m);
      }
      parentPort.postMessage({ id, result: { removed, revision } });
      return;
    }
    if (type === 'export-all') {
      if (fileMode ? files.indexing : indexing) throw Error(L('text0450'));
      require('./exporter.cjs')
        .exportLogs({
          dbPath: workerData.path + (fileMode ? '.files' : ''),
          filePaths: fileMode ? [...files.files] : null,
          destination: msg.destination,
          filtered: !!msg.filtered,
          progress: (data) => parentPort.postMessage({ event: 'export-progress', ...data }),
        })
        .then((result) => parentPort.postMessage({ id, result }))
        .catch((error) => parentPort.postMessage({ id, error: error.message }));
      return;
    }
    if (type === 'cancel-files') {
      files.cancel();
      parentPort.postMessage({ id, result: { revision } });
      return;
    }
    if (type === 'files') {
      fileMode = true;
      revision++;
      files.start(msg.paths, { rules, mode, sensitive, ...options }, revision);
      parentPort.postMessage({ id, result: { revision } });
      return;
    }
    if (type === 'live') {
      if (fileMode) {
        files.cancel();
        fileMode = false;
        revision++;
        matchedTotal = 0;
        indexCursor = 0;
        indexing = true;
        db.exec('UPDATE logs SET matched=0');
        const v = revision;
        setImmediate(() => reindex(v));
      }
      parentPort.postMessage({ id, result: { revision } });
      return;
    }
    if (type === 'locate') {
      const result = require('./navigation.cjs').locate(
        fileMode ? files.db : db,
        fileMode ? 'lines' : 'logs',
        msg,
        require('./core.cjs').pageSize(msg.size),
        revision,
      );
      parentPort.postMessage({ id, result });
      return;
    }
    if (fileMode && type === 'page') {
      parentPort.postMessage({ id, result: files.page(msg) });
      return;
    }
    if (fileMode && type === 'stats') {
      parentPort.postMessage({ id, result: files.stats() });
      return;
    }
    if (fileMode && type === 'clear') {
      files.cancel();
      fileMode = false;
    }
    if (type === 'ingest') {
      let hits = [];
      db.exec('BEGIN');
      try {
        for (const text of msg.lines) {
          const b = Buffer.byteLength(text);
          const hit = matches(text, rules, mode, sensitive, options);
          insert.run(++seq, text, b, +hit);
          total++;
          bytes += b;
          matchedTotal += +hit;
          if (hit) {
            hits.push({ id: seq, text: text.slice(0, 160) });
            if (hits.length > 3) hits.shift();
          }
        }
        // 实时日志按项目时长/磁盘上限停止；分页限制内存，不静默丢弃历史行。
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      result = { hits, revision };
    } else if (type === 'rules') {
      const nextRules = normalizeRules(msg.rules).filter((r) => !r.disabled);
      const nextOptions = require('./query.cjs').queryOptions(msg);
      require('./query.cjs').validateQuery(nextRules, !!msg.sensitive, nextOptions);
      rules = nextRules;
      options = nextOptions;
      mode = msg.mode === 'all' ? 'all' : 'any';
      sensitive = !!msg.sensitive;
      revision++;
      matchedTotal = 0;
      indexCursor = 0;
      indexing = !!(rules.length || options.level || options.pid);
      if (indexing) {
        db.exec('UPDATE logs SET matched=0');
        const v = revision;
        setImmediate(() => reindex(v));
      }
      result = { revision };
      if (fileMode) files.configure({ rules, mode, sensitive, ...options }, revision);
    } else if (type === 'page') {
      const filtered = !!msg.filtered;
      if (filtered && !rules.length && !(options.level || options.pid)) {
        parentPort.postMessage({
          id,
          result: {
            rows: [],
            count: 0,
            pages: 1,
            page: 1,
            size: require('./core.cjs').pageSize(msg.size),
            revision,
            indexing,
          },
        });
        return;
      }
      const count = filtered ? matchedTotal : total;
      const size = require('./core.cjs').pageSize(msg.size);
      const pages = Math.max(1, Math.ceil(count / size));
      const page =
        msg.page === 'last' ? pages : Math.min(pages, Math.max(1, Number(msg.page) || 1));
      const rows = db
        .prepare(
          `SELECT id,text FROM logs ${filtered ? 'WHERE matched=1' : ''} ORDER BY id ${msg.page === 'last' ? 'DESC' : ''} LIMIT ? OFFSET ?`,
        )
        .all(size, msg.page === 'last' ? 0 : (page - 1) * size);
      if (msg.page === 'last') rows.reverse();
      for (const row of rows) row.noteKey = require('./row-key.cjs')(row);
      if (options.regex || options.wholeWord)
        for (const row of rows)
          row.highlights = require('./query.cjs').ranges(
            row.text,
            rules,
            sensitive,
            rows.length > 1000 ? 16 : 1000,
            options,
          );
      result = { rows, count, pages, page, size, revision, indexing };
    } else if (type === 'stats') {
      result = {
        total,
        bytes,
        evicted,
        indexing,
        queryRunning: indexing,
        queryProcessed: indexCursor,
        queryTotal: seq,
        revision,
        latestId: seq,
      };
    } else if (type === 'clear') {
      revision++;
      indexing = false;
      db.exec('DELETE FROM logs; PRAGMA wal_checkpoint(TRUNCATE); VACUUM');
      total = 0;
      bytes = 0;
      evicted = 0;
      matchedTotal = 0;
      result = { revision };
    } else throw Error(L('text0451'));
    parentPort.postMessage({ id, result });
  } catch (e) {
    parentPort.postMessage({ id: msg.id, error: e.message });
  }
});
