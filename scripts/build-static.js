// Build only the static site. Express continues serving public/ unchanged.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function build(out, multiplayerUrl) {
  fs.cpSync(path.join(root, 'public'), out, { recursive: true });
  const vendor = path.join(out, 'vendor');
  fs.mkdirSync(vendor, { recursive: true });
  fs.copyFileSync(require.resolve('qrcode-generator'), path.join(vendor, 'qrcode.js'));
  const fonts = path.dirname(require.resolve('@fontsource/pixelify-sans'));
  const three = path.dirname(require.resolve('three'));
  for (const weight of [400, 700]) {
    fs.copyFileSync(path.join(fonts, 'files', 'pixelify-sans-latin-' + weight + '-normal.woff2'),
      path.join(vendor, 'pixel-' + weight + '.woff2'));
  }
  fs.copyFileSync(path.join(fonts, 'LICENSE'), path.join(vendor, 'pixel-LICENSE'));
  fs.copyFileSync(path.join(three, 'three.min.js'), path.join(vendor, 'three-r160.min.js'));
  fs.copyFileSync(path.join(three, '../LICENSE'), path.join(vendor, 'three-LICENSE'));

  // Only package the two game logic modules. No server, credentials or save files.
  const wrap = file => '(require, module) => {\n' + read(file) + '\n}';
  fs.writeFileSync(path.join(out, 'solo.js'),
    '(' + require('./solo').toString() + ')(' + wrap('server/study.js') + ',' + wrap('server/store.js') + ');');
  let html = read('public/index.html').replace('/socket.io/socket.io.js', '/solo.js');
  if (multiplayerUrl) {
    const url = new URL(multiplayerUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('CAFE_MULTIPLAYER_URL must be a public HTTPS origin');
    }
    html = html.replace('id="invite-cafe" hidden', 'id="invite-cafe" data-server="' + url.origin + '"');
  }
  fs.writeFileSync(path.join(out, 'index.html'), html);
  fs.writeFileSync(path.join(out, 'sw.js'), read('public/sw.js')
    .replace("  '/main.js',", "  '/main.js',\n  '/solo.js',"));
}
if (require.main === module) build(path.join(root, 'dist'), process.env.CAFE_MULTIPLAYER_URL ?? 'https://twoam-cafe.onrender.com');
module.exports = build;
