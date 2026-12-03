const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const esbuild = require('esbuild');
const version = '2.43.70';
const base = 'https://player.cdnvideohub.com/s2/v' + version + '/';
const root = path.join(__dirname, 'web/yummy/cvh-compat/vendor');
// Pin both protocol peers and reject silently replaced upstream assets.
const assets = [
  ['video-player.umd.js', 'sdk.js', '580b157cd2dac3e250a8bb88db50ffbf28048918973a9d3f36285a539f09d754'],
  ['frame/index.js', 'frame.js', 'f720fb0489ca7315f08bfdc2d9973ae4b8066a2c437f5c6011cbd38a101ee9ea'],
  ['frame/style.css', 'frame.css', '8a5d75b4a14537d649f389c8e2a9dfa81e8a3e2fa84cc52ad17019a4d501dab7']
];
async function get(url) {
  const r = await fetch(url, {signal: AbortSignal.timeout(30000)});
  if (!r.ok) throw Error('CVH asset HTTP ' + r.status + ': ' + url);
  return Buffer.from(await r.arrayBuffer());
}
async function main() {
  await fs.mkdir(root, {recursive:true});
  for (const [source, name, hash] of assets) {
    const bytes = await get(base + source);
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('CVH upstream asset changed: ' + source);
    let code = bytes.toString('utf8');
    if (name === 'sdk.js') {
      if (!code.includes('__PLAYER_FRAME_URL__')) throw Error('Missing SDK frame override');
      // Keep the provider's own relative metrics configuration on its original CDN.
      code = code.replace('new URL("media-hills-pixels.json",', 'new URL("' + base + 'media-hills-pixels.json",');
    }
    if (name.endsWith('.js')) {
      code = esbuild.transformSync(code, {target:'chrome84',format:'iife',minify:true,legalComments:'eof'}).code;
    } else {
      // The player fills this iframe, so container dimensions equal viewport dimensions.
      code = code.replace(/(\d*\.?\d+)cqw\b/g, '$1vw').replace(/(\d*\.?\d+)cqh\b/g, '$1vh')
        .replace(/@container\s*\(/g, '@media (').replace(/(\d*\.?\d+)[dsl]vh\b/g, '$1vh');
      code = esbuild.transformSync(code, {loader:'css',target:'chrome84',minify:true}).code;
    }
    await fs.writeFile(path.join(root, name), code);
  }
  const polyfills = await esbuild.build({stdin:{contents:"import 'core-js/actual';",resolveDir:__dirname},bundle:true,platform:'browser',target:'chrome84',format:'iife',minify:true,write:false,legalComments:'eof'});
  await fs.writeFile(path.join(root, 'polyfills.js'), polyfills.outputFiles[0].contents);
  await fs.copyFile(path.join(path.dirname(require.resolve('core-js/package.json')), 'LICENSE'), path.join(root, 'core-js-LICENSE.txt'));
  await fs.writeFile(path.join(root, 'SOURCES.txt'), 'CVH browser compatibility build for Chromium 84.\nUpstream version: ' + version + '\n' + assets.map(a => base+a[0]+'\nSHA256 '+a[2]).join('\n') + '\nOriginal provider logic, ads and content restrictions retained.\ncore-js 3.50.0, MIT: https://github.com/zloirock/core-js\n');
  console.log('Prepared CVH compatibility assets, version ' + version);
}
main().catch(e => {console.error(e.message);process.exitCode=1;});
