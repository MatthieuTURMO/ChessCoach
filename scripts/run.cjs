// Lance un outil du projet (vite, vitest, tsc) avec la bonne version de Node,
// même si le terminal utilise une version plus ancienne.
// Ce fichier doit rester compatible avec Node 10 : CommonJS, syntaxe simple.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Casse réelle du chemin : depuis « c:\ » au lieu de « C:\ », Vitest se charge
// deux fois et tous les tests échouent.
const root = fs.realpathSync.native(path.join(__dirname, '..'));
const wanted = fs.readFileSync(path.join(root, '.node-version'), 'utf8').trim();

function isRecentEnough(version) {
  const parts = version.split('.').map(Number);
  return parts[0] > 24 || (parts[0] === 24 && parts[1] >= 15);
}

function findNode() {
  if (isRecentEnough(process.versions.node)) return process.execPath;
  const bases = [
    process.env.FNM_DIR,
    process.env.APPDATA && path.join(process.env.APPDATA, 'fnm'),
  ].filter(Boolean);
  for (const base of bases) {
    const dir = path.join(base, 'node-versions', 'v' + wanted, 'installation');
    const exe = path.join(dir, 'node.exe');
    if (fs.existsSync(exe)) return exe;
  }
  console.error(
    'ChessCoach demande Node 24.15 ou plus récent (version actuelle : ' +
      process.versions.node + ').\nInstalle-le avec : fnm install ' + wanted
  );
  process.exit(1);
}

const tool = process.argv[2];
const packages = { vite: 'vite', vitest: 'vitest', tsc: 'typescript' };
const packageDir = path.join(root, 'node_modules', packages[tool]);
const bin = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')).bin;
const entry = path.join(packageDir, typeof bin === 'string' ? bin : bin[tool]);

const result = spawnSync(findNode(), [entry].concat(process.argv.slice(3)), {
  cwd: root,
  stdio: 'inherit',
});
if (result.error) console.error(result.error.message);
process.exit(result.status === null ? 1 : result.status);
