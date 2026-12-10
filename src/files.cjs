const L = require('./i18n.cjs').t;
// 本地文件的磁盘偏移索引、分块读取、分页查询及缓存复用调度。
// File index stores byte offsets, not source text. Completed caches are validated before reuse.
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { matches, compileMatcher, MAX_LINE } = require('./core.cjs');
class FileIndex {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-8192; CREATE TABLE IF NOT EXISTS cache_state(id INTEGER PRIMARY KEY,value TEXT); CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY,file INTEGER,offset INTEGER,length INTEGER,matched INTEGER,stamp REAL); CREATE INDEX IF NOT EXISTS hits ON lines(id) WHERE matched=1; CREATE INDEX IF NOT EXISTS source_line ON lines(file,offset)',
    );
    this.handles = new Map();
    this.readCache = new Map();
    this.files = [];
    this.generation = 0;
    this.matchedTotal = 0;
    this.total = 0;
    this.bytes = 0;
    this.progress = 0;
    this.indexing = false;
    this.error = '';
  }
  text(row) {
    const file = this.files[row.file];
    let fd = this.handles.get(file);
    if (fd === undefined) {
      // 多文件读取限制打开的句柄数量，避免数百文件导致资源耗尽。
      if (this.handles.size >= 16) {
        const oldest = this.handles.keys().next().value;
        fs.closeSync(this.handles.get(oldest));
        this.handles.delete(oldest);
      }
      fd = fs.openSync(file, 'r');
      this.handles.set(file, fd);
    }
    try {
      const length = Math.min(row.length, MAX_LINE * 4);
      let cached = this.readCache.get(file);
      if (
        !cached ||
        row.offset < cached.offset ||
        row.offset + length > cached.offset + cached.length
      ) {
        const buffer = Buffer.allocUnsafe(1024 * 1024);
        cached = {
          buffer,
          offset: row.offset,
          length: fs.readSync(fd, buffer, 0, buffer.length, row.offset),
        };
        if (this.readCache.size >= 4 && !this.readCache.has(file))
          this.readCache.delete(this.readCache.keys().next().value);
        this.readCache.set(file, cached);
      }
      const start = row.offset - cached.offset,
        b = cached.buffer.subarray(start, start + Math.min(length, cached.length - start));
      const n = b.length;
      let text = b
        .subarray(0, n)
        .toString('utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\r$/, '');
      if (text.length > MAX_LINE || row.length > n) text = text.slice(0, MAX_LINE) + L('text0124');
      return text;
    } finally {
    }
  }
  start(paths, options, revision) {
    options = { ...options, rules: options.rules.filter((r) => !r.disabled) };
    this.cancel();
    this.files = paths;
    this.options = options;
    this.matcher = compileMatcher(options.rules, options.mode, options.sensitive, options);
    this.revision = revision;
    this.matchedTotal = 0;
    this.total = 0;
    this.bytes = 0;
    this.progress = 0;
    this.error = '';
    this.complete = false;
    this.indexing = true;
    this.scanning = true;
    this.pendingQuery = false;
    this.resume = null;
    this.cacheReuse = L('text0148');
    const generation = this.generation;
    this.openCached(paths, generation).catch((e) => {
      if (generation === this.generation) {
        this.error = e.message;
        this.scanning = false;
        this.indexing = false;
        this.onStateChange?.();
      }
    });
  }
  cancel() {
    for (const worker of this.queryWorkers || []) worker.terminate();
    this.queryWorkers = null;
    this.scanning = false;
    this.generation++;
    this.indexing = false;
    this.stream?.destroy();
    for (const fd of this.handles.values()) fs.closeSync(fd);
    this.handles.clear();
    this.readCache.clear();
  }
  async openCached(paths, generation) {
    const cache = require('./file-cache.cjs');
    if ((await cache.restore(this, paths, generation)) || generation !== this.generation) return;
    if (!this.resume) {
      this.total = 0;
      this.matchedTotal = 0;
      this.db.exec('DELETE FROM lines');
    }
    cache.invalidate(this);
    await this.scan(generation);
  }
  async scan(generation) {
    const metadata = [];
    for (let order = 0; order < this.files.length; order++) {
      const file = this.files[order],
        stat = await fs.promises.stat(file),
        handle = await fs.promises.open(file, 'r');
      let stamp;
      try {
        const buffer = Buffer.alloc(512);
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
        stamp = require('./log-time.cjs').logTime(
          buffer
            .subarray(0, bytesRead)
            .toString('utf8')
            .split('\n')[0]
            .replace(/^\uFEFF/, ''),
          stat.mtimeMs,
        );
      } finally {
        await handle.close();
      }
      if (generation !== this.generation) return;
      metadata.push({ file, stamp, order, size: stat.size, mtime: stat.mtimeMs });
    }
    if (!this.resume)
      metadata.sort(
        (a, b) =>
          (a.stamp === null) - (b.stamp === null) ||
          (a.stamp ?? 0) - (b.stamp ?? 0) ||
          a.order - b.order,
      );
    this.files = metadata.map((m) => m.file);
    this.sourceStats = metadata;
    this.bytes = metadata.reduce((n, m) => n + m.size, 0);
    const insert = this.db.prepare('INSERT INTO lines VALUES(?,?,?,?,?,?)'),
      batchInsert = this.db.prepare(
        'INSERT INTO lines VALUES' + Array(1024).fill('(?,?,?,?,?,?)').join(','),
      );
    for (let file = this.resume?.file || 0; file < this.files.length; file++) {
      const stat = await fs.promises.stat(this.files[file]);
      if (generation !== this.generation) return;
      if (!stat.isFile()) throw Error(L('text0149'));
      let stamp = null,
        firstLine = true;
      const time = (text) => {
        if (firstLine) {
          stamp = require('./log-time.cjs').logTime(text, stat.mtimeMs);
          firstLine = false;
        }
        return stamp;
      };
      let offset = file === this.resume?.file ? this.resume.offset : 0,
        start = offset;
      const stream = fs.createReadStream(this.files[file], {
        highWaterMark: 1024 * 1024,
        start: offset,
      });
      this.stream = stream;
      for await (const chunk of stream) {
        if (generation !== this.generation) return;
        const batch = [];
        this.db.exec('BEGIN');
        try {
          for (let i = chunk.indexOf(10); i !== -1; i = chunk.indexOf(10, i + 1)) {
            const length = offset + i - start;
            const hit =
              this.options.rules.length || this.options.level || this.options.pid
                ? +this.matcher(this.text({ file, offset: start, length }))
                : 0;
            batch.push(++this.total, file, start, length, hit, null);
            if (batch.length === 6144) {
              batchInsert.run(...batch);
              batch.length = 0;
            }
            this.matchedTotal += hit;
            start = offset + i + 1;
          }
          for (let at = 0; at < batch.length; at += 6) insert.run(...batch.slice(at, at + 6));
          this.db.exec('COMMIT');
        } catch (e) {
          this.db.exec('ROLLBACK');
          throw e;
        }
        offset += chunk.length;
        this.progress += chunk.length;
        await new Promise((r) => setImmediate(r));
      }
      if (generation !== this.generation) return;
      if (offset > start) {
        const row = { file, offset: start, length: offset - start };
        const text = this.text(row);
        const hit = +this.matcher(text);
        insert.run(++this.total, file, start, row.length, hit, null);
        this.matchedTotal += hit;
      }
    }
    if (generation === this.generation) {
      this.complete = true;
      this.indexing = false;
      this.scanning = false;
      if (!this.pendingQuery) {
        await require('./file-cache.cjs').save(this, generation);
        this.onStateChange?.();
      }
      if (this.pendingQuery) {
        this.pendingQuery = false;
        this.configure(this.options, this.revision);
      }
    }
  }
  configure(options, revision) {
    options = { ...options, rules: options.rules.filter((r) => !r.disabled) };
    require('./file-cache.cjs').invalidate(this);
    if (this.scanning) {
      this.options = options;
      this.matcher = compileMatcher(options.rules, options.mode, options.sensitive, options);
      this.revision = revision;
      this.pendingQuery = true;
      return;
    }
    // 中断导入后，完整查询需要先继续建立完整索引，不能把部分索引当作完整缓存。
    if (!this.complete && (options.rules.length || options.level || options.pid)) {
      this.start([...this.files], options, revision);
      return;
    }
    this.cancel();
    this.options = options;
    this.matcher = compileMatcher(options.rules, options.mode, options.sensitive, options);
    this.revision = revision;
    if (!options.rules.length && !(options.level || options.pid)) {
      this.matchedTotal = 0;
      require('./file-cache.cjs')
        .save(this, this.generation)
        .catch((e) => {
          this.error = e.message;
        });
      this.onStateChange?.();
      return;
    }
    this.matchedTotal = Number(
      this.db.prepare('SELECT count(*) n FROM lines WHERE matched=1').get().n,
    );
    this.indexing = true;
    this.queryProcessed = 0;
    this.error = '';
    const generation = this.generation;
    const run = () =>
      require(
        process.env.LOGCATCH_PARALLEL_QUERY !== '0' &&
          this.files.length > 1 &&
          (this.bytes >= 128 * 1024 * 1024 || process.env.LOGCATCH_PARALLEL_QUERY === '1')
          ? './file-query-parallel.cjs'
          : './file-query.cjs',
      ).scan(this, options, generation);
    run().catch((e) => {
      if (generation === this.generation) {
        this.error = e.message;
        this.scanning = false;
        this.indexing = false;
      }
    });
  }
  page(msg) {
    const filtered = !!msg.filtered;
    if (
      filtered &&
      (this.pendingQuery ||
        (!this.options.rules.length && !(this.options.level || this.options.pid)))
    )
      return {
        rows: [],
        count: 0,
        pages: 1,
        page: 1,
        size: require('./core.cjs').pageSize(msg.size),
        revision: this.revision,
        indexing:
          this.indexing && !!(this.options.rules.length || this.options.level || this.options.pid),
        orderVersion: this.scanning ? 0 : 1,
      };
    const count = filtered ? this.matchedTotal : this.total;
    const size = require('./core.cjs').pageSize(msg.size);
    const pages = Math.max(1, Math.ceil(count / size));
    const page = msg.page === 'last' ? pages : Math.max(1, Math.min(pages, Number(msg.page) || 1));
    const rows = this.db
      .prepare(
        `SELECT * FROM lines ${filtered ? 'WHERE matched=1' : ''} ORDER BY id ${msg.page === 'last' ? 'DESC' : ''} LIMIT ? OFFSET ?`,
      )
      .all(size, msg.page === 'last' ? 0 : (page - 1) * size)
      .map((r) => ({ id: r.id, text: this.text(r), file: this.files[r.file], offset: r.offset }));
    for (const row of rows) row.noteKey = require('./row-key.cjs')(row);
    if (this.options.regex || this.options.wholeWord)
      for (const row of rows)
        row.highlights = require('./query.cjs').ranges(
          row.text,
          this.options.rules,
          this.options.sensitive,
          rows.length > 1000 ? 16 : 1000,
          this.options,
        );
    if (msg.page === 'last') rows.reverse();
    return {
      rows,
      count,
      pages,
      page,
      size,
      revision: this.revision,
      indexing: this.indexing,
      orderVersion: this.scanning ? 0 : 1,
    };
  }
  stats() {
    return {
      queryRunning:
        this.indexing && !!(this.options?.rules.length || this.options?.level || this.options?.pid),
      queryProcessed: this.scanning ? this.progress : this.queryProcessed || 0,
      queryTotal: this.scanning ? this.bytes : this.total,
      scanning: this.scanning,
      total: this.total,
      bytes: this.bytes,
      evicted: 0,
      indexing: this.indexing,
      revision: this.revision,
      fileMode: true,
      cacheReuse: this.cacheReuse,
      files: this.files,
      progress: this.progress,
      error: this.error,
    };
  }
}
module.exports = { FileIndex };
