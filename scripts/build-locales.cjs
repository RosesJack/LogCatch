// 编译语言资源与 HTML 页面，保留结构、属性和所有功能 ID；发现漏译即停止构建。
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../src');
module.exports = () => {
  const zh = require(path.join(root, 'locales/zh-CN.json'));
  const en = {
    ...require(path.join(root, 'locales/preferences-en.json')),
    ...require(path.join(root, 'locales/en-text.json')),
  };
  const terms = require(path.join(root, 'locales/html-en.json'));
  for (const [key, value] of Object.entries(zh)) {
    if (en[key] !== undefined) continue;
    let translated = value;
    for (const [a, b] of Object.entries(terms).sort((a, b) => b[0].length - a[0].length))
      translated = translated.split(a).join(b);
    if (/[\u4e00-\u9fff]/.test(translated))
      throw Error('Missing English translation: ' + key + ': ' + translated);
    en[key] = translated;
  }
  fs.writeFileSync(path.join(root, 'locales/en.json'), JSON.stringify(en, null, 2) + '\n');
  const template = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8');
  for (const language of ['zh-CN', 'en']) {
    const messages = language === 'en' ? en : zh;
    const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => messages[key]);
    fs.writeFileSync(
      path.join(root, language === 'en' ? 'index.en.html' : 'index.html'),
      html.replace('lang="zh-CN"', 'lang="' + language + '"').replace(/^[ \t]+$/gm, ''),
    );
  }
};
if (require.main === module) module.exports();
