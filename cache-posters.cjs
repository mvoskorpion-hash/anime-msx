const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.join(__dirname, 'web/yummy');
async function get(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw Error(url + ': ' + response.status);
  return response;
}
async function main() {
  await fs.mkdir(path.join(root, 'posters'), {recursive:true});
  const urls = new Set();
  for (const query of ['sort=rating&sort_forward=false', 'sort=top&sort_forward=true']) {
    for (let offset = 0; offset < 100; offset += 50) {
      const data = await (await get('https://api.yani.tv/anime?limit=50&offset='+offset+'&'+query)).json();
      if (!Array.isArray(data.response)) throw Error('Invalid poster catalog');
      for (const anime of data.response) {
        const url = anime.poster && anime.poster.fullsize;
        if (typeof url === 'string' && /^(?:https:)?\/\/static\.yani\.tv\/posters\/full\/[\w-]+\.jpe?g$/i.test(url)) urls.add(url.replace(/^\/\//, 'https://'));
      }
    }
  }
  const queue = Array.from(urls), cache = {};
  let failures = 0;
  await Promise.all(Array.from({length:6}, async () => {
    while (queue.length) {
      const url = queue.shift(), name = url.split('/').pop();
      try {
        const bytes = Buffer.from(await (await get(url)).arrayBuffer());
        if (bytes[0] !== 255 || bytes[1] !== 216) throw Error('Not JPEG');
        await fs.writeFile(path.join(root, 'posters', name), bytes);
        cache[url] = 'posters/' + name;
      } catch (error) { failures++; console.warn('Poster unavailable: '+name); }
    }
  }));
  if (!Object.keys(cache).length) throw Error('No JPEG posters downloaded');
  await fs.writeFile(path.join(root, 'poster-cache.js'), 'window.YUMMY_POSTERS='+JSON.stringify(cache)+';\n');
  console.log('Cached JPEG posters: '+Object.keys(cache).length+'; unavailable: '+failures);
}
main().catch(error => {console.error(error.message);process.exitCode=1;});
