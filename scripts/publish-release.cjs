// 中文说明：创建 GitHub 草稿、上传校验后的产物和清单，并按参数正式发布。
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
(async () => {
  const root = path.resolve(__dirname, '..'),
    version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const dir = path.join(root, 'releases', 'v' + version),
    manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const credential = cp.spawnSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\npath=RosesJack/LogCatch.git\n\n',
    encoding: 'utf8',
    timeout: 10000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
  });
  const token = (credential.stdout || '')
    .split('\n')
    .find((line) => line.startsWith('password='))
    ?.slice(9);
  if (!token) throw Error('No GitHub credential available');
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'LogCatch-release',
  };
  const base = 'https://api.github.com/repos/RosesJack/LogCatch';
  async function api(url, options = {}) {
    const response = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
    if (response.status === 204) return {};
    const data = await response.json();
    if (!response.ok)
      throw Error('GitHub ' + response.status + ': ' + (data.message || 'request failed'));
    return data;
  }
  let release;
  const existing = await fetch(base + '/releases/tags/v' + version, { headers });
  if (existing.status === 404)
    release = await api(base + '/releases', {
      method: 'POST',
      body: JSON.stringify({
        tag_name: 'v' + version,
        target_commitish: manifest.commit,
        name: 'LogCatch v' + version + ' · ' + manifest.releaseDate,
        draft: true,
        body: fs.readFileSync(path.join(dir, 'README.md'), 'utf8'),
      }),
    });
  else if (existing.ok) release = await existing.json();
  else throw Error('Cannot inspect GitHub release: ' + existing.status);
  for (const name of [
    manifest.file,
    ...(manifest.installer ? [manifest.installer.file] : []),
    'SHA256SUMS.txt',
    'manifest.json',
  ]) {
    const file = path.join(dir, name),
      size = fs.statSync(file).size,
      asset = release.assets.find((item) => item.name === name);
    if (asset && asset.state !== 'uploaded') {
      await api(base + '/releases/assets/' + asset.id, { method: 'DELETE' });
    } else if (asset) {
      if (asset.size !== size)
        throw Error('Release asset already exists with a different size: ' + name);
      console.log('Kept existing asset ' + name);
      continue;
    }
    async function* chunks() {
      let sent = 0,
        last = 0;
      for await (const chunk of fs.createReadStream(file)) {
        sent += chunk.length;
        if (sent - last >= 32 * 1024 * 1024) {
          last = sent;
          console.log('Uploading ' + name + ': ' + Math.round((sent / size) * 100) + '%');
        }
        yield chunk;
      }
    }
    const stream = chunks();
    await api(release.upload_url.replace(/\{.*$/, '') + '?name=' + encodeURIComponent(name), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
      body: stream,
      duplex: 'half',
    });
    console.log('Uploaded ' + name);
  }
  if (process.argv.includes('--publish')) {
    if (release.draft)
      release = await api(base + '/releases/' + release.id, {
        method: 'PATCH',
        body: JSON.stringify({ draft: false }),
      });
    console.log('Published ' + release.html_url);
  } else console.log('Prepared draft ' + release.html_url);
})().catch((error) => {
  console.error(error.message, error.cause?.code || '', error.cause?.message || '');
  process.exitCode = 1;
});
