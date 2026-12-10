// 主进程与工作线程共用的语言资源入口；缺失键回退中文，业务代码不拼写界面文案。
const catalogs = { 'zh-CN': require('./locales/zh-CN.json'), en: require('./locales/en.json') };
let language = 'zh-CN';
function setLanguage(value) {
  language = value === 'en' ? 'en' : 'zh-CN';
}
function t(key) {
  return catalogs[language][key] ?? catalogs['zh-CN'][key] ?? key;
}
function messages(value = language) {
  return catalogs[value === 'en' ? 'en' : 'zh-CN'];
}
module.exports = { setLanguage, t, messages, language: () => language };
