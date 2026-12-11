// 按依赖顺序生成渲染脚本包；输出为生成文件，不直接手工编辑。
const fs = require('node:fs');
const path = require('node:path');
function build() {
  require('./build-shell.cjs')();
  require('./build-native.cjs')();
  require('./build-locales.cjs')();
  const root = path.join(__dirname, '..', 'src');
  const files = [
    'localization.js',
    'motion.js',
    'log-level.js',
    'renderer.js',
    'about.js',
    'splitter.js',
    'workspace.js',
    'reading.js',
    'annotation-route.js',
    'annotation-layout.js',
    'annotation-floats.js',
    'annotation-sidebar.js',
    'compact-layout.js',
    'toolbar-enhancements.js',
    'control-icons.js',
    'refined-toolbar.js',
    'cache-manager.js',
    'toolbar-dock.js',
    'search-task.js',
    'extended-controls.js',
    'process-search.js',
    'responsive-toolbar.js',
    'usage-tips.js',
    'shortcuts.js',
    'preferences.js',
    'startup.js',
  ];
  fs.writeFileSync(
    path.join(root, 'app.bundle.js'),
    files
      .map(
        (file) =>
          '\nperformance.mark(' +
          JSON.stringify(file) +
          ');\n// ' +
          file +
          '\n' +
          fs.readFileSync(path.join(root, file), 'utf8') +
          '\n;',
      )
      .join('\n'),
  );
}
module.exports = build;
if (require.main === module) build();
