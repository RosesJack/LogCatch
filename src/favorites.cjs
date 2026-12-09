// 中文说明：组合搜索条件收藏的持久化、命名描述、编辑和导入导出。
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { normalizeRules } = require('./core.cjs');
function description(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('收藏描述必须是文本');
  return value.trim().slice(0, 1000);
}
class Favorites {
  constructor(file) {
    this.file = file;
    this.items = [];
    try {
      const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(stored))
        this.items = stored
          .slice(0, 100)
          .map((item) => ({
            ...item,
            description: description(item.description),
            rules: normalizeRules(item.rules),
          }))
          .filter(
            (item) =>
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              (item.rules.length || item.level),
          );
    } catch {}
  }
  action(data) {
    if (data?.type === 'list') return this.items;
    const next = this.items.map((item) => ({ ...item }));
    const name = String(data?.name || '')
      .trim()
      .slice(0, 80);
    if (data?.type === 'save' || data?.type === 'rename') {
      if (!name) throw Error('请输入收藏名称');
      if (
        next.some((item) => item.name.toLowerCase() === name.toLowerCase() && item.id !== data.id)
      )
        throw Error('已有同名收藏，请换一个名称');
    }
    if (data?.type === 'import') {
      if (
        !Array.isArray(data.items) ||
        data.items.length > 100 ||
        next.length + data.items.length > 100
      )
        throw Error('收藏总数不能超过 100');
      for (const raw of data.items) {
        if (!raw || typeof raw.name !== 'string' || !raw.name.trim())
          throw Error('收藏文件中的名称无效');
        const rules = normalizeRules(raw.rules),
          options = require('./query.cjs').queryOptions(raw);
        require('./query.cjs').validateQuery(rules, !!raw.sensitive, options);
        if (!rules.length && !options.level) throw Error('收藏文件中存在空查询');
        const base = raw.name.trim().slice(0, 65);
        let name = base,
          i = 2;
        while (next.some((item) => item.name.toLowerCase() === name.toLowerCase()))
          name = base + ' (导入' + i++ + ')';
        next.push({
          id: randomUUID(),
          name,
          description: description(raw.description),
          rules,
          mode: raw.mode === 'all' ? 'all' : 'any',
          sensitive: !!raw.sensitive,
          ...options,
        });
      }
    } else if (data?.type === 'save') {
      if (next.length >= 100) throw Error('最多保存 100 条收藏');
      const rules = normalizeRules(data.rules);
      require('./query.cjs').validateQuery(
        rules,
        !!data.sensitive,
        require('./query.cjs').queryOptions(data),
      );
      if (!rules.length && !data.level) throw Error('请先输入关键词或添加查询条件');
      next.unshift({
        id: randomUUID(),
        name,
        description: description(data.description),
        rules,
        mode: data.mode === 'all' ? 'all' : 'any',
        sensitive: !!data.sensitive,
        ...require('./query.cjs').queryOptions(data),
      });
    } else if (data?.type === 'rename') {
      const item = next.find((item) => item.id === data.id);
      if (!item) throw Error('收藏不存在');
      item.name = name;
    } else if (data?.type === 'describe') {
      const item = next.find((item) => item.id === data.id);
      if (!item) throw Error('收藏不存在');
      item.description = description(data.description);
    } else if (data?.type === 'delete') {
      const index = next.findIndex((item) => item.id === data.id);
      if (index < 0) throw Error('收藏不存在');
      next.splice(index, 1);
    } else throw Error('无效收藏操作');
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(next, null, 2));
    fs.renameSync(this.file + '.tmp', this.file);
    this.items = next;
    return this.items;
  }
}
module.exports = { Favorites };
