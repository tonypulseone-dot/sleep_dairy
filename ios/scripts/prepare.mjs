import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(root, 'ios/Stillup/Resources/Web');
await mkdir(out, { recursive: true });
function publicProfile(p) {
  if (!/^https:\/\/t\.me\/[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(p.contactUrl) ||
      !p.name || !p.approach || !Number.isInteger(p.experienceYears) || !Array.isArray(p.services)) {
    throw Error('Проверьте опубликованную анкету и ссылку Telegram');
  }
  const services = p.services.map(({kind,title,price})=>{
    if (!['analysis','support','consultation'].includes(kind) || !Number.isInteger(price) || price < 0)
      throw Error('Проверьте услуги');
    return {kind,title:String(title ?? ''),price};
  });
  return {name:String(p.name), approach:String(p.approach), experienceYears:p.experienceYears,
    contactUrl:String(p.contactUrl), services};
}
const directory = process.env.STILLUP_CATALOG
  ? JSON.parse(await readFile(process.env.STILLUP_CATALOG,'utf8')).map(publicProfile) : null;
await build({
  absWorkingDir: root, entryPoints: ['ios/client/app.tsx'], bundle: true, minify: true,
  target: 'safari17', outfile: join(out,'app.js'), legalComments: 'eof',
  define: {DIRECTORY: JSON.stringify(directory),'process.env.NODE_ENV': '"production"'},
  loader: {'.woff2':'dataurl','.png':'dataurl'},
  plugins: [{ name: 'localAssets', setup(builder) {
    builder.onResolve({ filter: /^\/(brand|fonts)\// }, args => ({path: join(root,'public',args.path)}));
  }}],
});
await copyFile(join(root,'public/brand/wordmark.png'), join(out,'wordmark.png'));
await copyFile(join(root,'ios/client/index.html'), join(out,'index.html'));
await writeFile(join(out,'catalog-mode.txt'),directory?'published':'sample');
const notices = await Promise.all(['react','react-dom','scheduler'].map(async name =>
  name + '\n' + await readFile(join(root,'node_modules',name,'LICENSE'),'utf8')));
notices.push(await readFile(join(root,'public/fonts/Montserrat-LICENSE.txt'),'utf8'));
await writeFile(join(out,'LICENSES.txt'), notices.join('\n\n'));
console.log('Готово', out);
