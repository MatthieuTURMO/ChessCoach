// Copie dans public/engine les seuls fichiers du moteur utiles au navigateur
// (le paquet npm complet pèse environ 200 Mo). Compatible avec Node 10.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = path.join(root, 'node_modules', 'stockfish');
const target = path.join(root, 'public', 'engine');
const files = [
  ['bin', 'stockfish-19-lite-single.js'],
  ['bin', 'stockfish-19-lite-single.wasm'],
  ['', 'Copying.txt'], // licence GPL-3.0, à distribuer avec le moteur
];

for (const dir of [path.dirname(target), target]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);
}
for (const [dir, name] of files) {
  const from = path.join(source, dir, name);
  const to = path.join(target, name);
  if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(from).size) {
    fs.copyFileSync(from, to);
  }
}
