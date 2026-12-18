const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const path = require('node:path');
const esbuild = require('esbuild');

const packages = [
  ['hls', 'hls.js@1.7.5', 'hls.min.js',
    '99a4302fc2142d36c221ab34a88a0804efe1f4670b4420da8e2a712f4f77d85a',
    'ca8773cf798c7ed997d4dd7c8e23c348699f8d5b7462636694cc14de6cda12db'],
  ['shaka', 'shaka-player@4.16.59', 'shaka-player.compiled.js',
    'ce18cbb5e3e91693f13be9a45afb6494862302d33522444079e9f20bb75ba1b8',
    'fc864142db979a28a357eb25b5442a2b42f90118aa5fd9549d417559aa38b3f3'],
  ['videojs', 'video.js@8.24.2', 'video.min.js',
    '8723f5804455c25e77097055ecc6bf98933015f072ae0c9f387a86ece1e84088',
    '25be5c0d5db286add77f5e4d21886800cf38296f50c71fc2d582a2223312b23c']
];

async function asset(url, name, hash) {
  let bytes;
  if (process.argv[2]) bytes = await fs.readFile(path.join(process.argv[2], name));
  else {
    const response = await fetch('https://cdn.jsdelivr.net/npm/' + url, {signal: AbortSignal.timeout(45000)});
    if (!response.ok) throw Error(url + ': HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('Invalid checksum: ' + name);
  return bytes.toString('utf8');
}
async function prepare() {
  const dir = path.join(__dirname, 'web/js/engines');
  await fs.mkdir(dir, {recursive:true});
  for (const [id, pkg, file, hash, licenseHash] of packages) {
    const code = await asset(pkg + '/dist/' + file, id + '.js', hash);
    const license = await asset(pkg + '/LICENSE', id + '.LICENSE', licenseHash);
    const result = await esbuild.transform(code, {target:'chrome84',minify:true,legalComments:'eof'});
    await fs.writeFile(path.join(dir, pkg + '.js'), result.code);
    await fs.writeFile(path.join(dir, pkg + '.LICENSE.txt'), license);
  }
  // Give the bundled legacy build a separate global so both can coexist.
  const legacy = await fs.readFile(path.join(dir,'../hls.min.js'),'utf8');
  await fs.writeFile(path.join(dir,'legacy.js'), '(function(){var module={exports:{}},exports=module.exports;\n' + legacy + '\nwindow.LegacyHls=module.exports;})();');
}
prepare().catch(error=>{console.error(error.message);process.exitCode=1;});
