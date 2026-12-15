import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
const source = path.join(dist, 'assets', 'node_modules');
const target = path.join(dist, 'assets', 'vendor_assets');

if (!fs.existsSync(dist)) {
  console.error('dist introuvable. Lancez d’abord expo export.');
  process.exit(1);
}

if (fs.existsSync(source)) {
  fs.mkdirSync(target, { recursive: true });
  fs.cpSync(source, target, { recursive: true, force: true });
  console.log('Fonts copiées vers assets/vendor_assets.');
} else {
  console.log('Aucun assets/node_modules à copier.');
}

fs.writeFileSync(
  path.join(dist, 'vercel.json'),
  JSON.stringify(
    {
      cleanUrls: true,
      trailingSlash: false,
      rewrites: [
        {
          source: '/assets/node_modules/(.*)',
          destination: '/assets/vendor_assets/$1',
        },
      ],
    },
    null,
    2,
  ) + '\n',
  'utf8',
);

console.log('vercel.json préparé avec la redirection des fonts.');
