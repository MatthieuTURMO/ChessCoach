// Vérifie qu'aucun secret (clé d'API, mot de passe, clé privée…) ni fichier
// sensible ne part dans un commit. Lancé par le hook git pre-commit, par le
// hook Claude Code et par « npm run check-secrets ».
//
//   node scripts/check-secrets.cjs              fichiers indexés (par défaut)
//   node scripts/check-secrets.cjs --all        tous les fichiers suivis
//   node scripts/check-secrets.cjs --claude-hook  hook PreToolUse de Claude Code
//
// Une ligne contenant « secret-scan:ignore » est ignorée volontairement.
// Ce fichier doit rester compatible avec Node 10 : CommonJS, syntaxe simple.
'use strict';
const { spawnSync } = require('child_process');

const IGNORE_MARKER = 'secret-scan:ignore';
const LARGE_FILE_BYTES = 1024 * 1024;
const SKIPPED_PATHS = ['package-lock.json'];

const FORBIDDEN_PATHS = [
  { test: /(^|\/)\.env(\..+)?$/, label: 'fichier d\'environnement (.env)', unless: /(^|\/)\.env\.example$/ },
  { test: /\.(pem|key|p12|pfx|keystore|jks)$/i, label: 'clé ou certificat' },
  { test: /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/, label: 'clé SSH' },
  { test: /(^|\/)[^/]*credentials[^/]*\.json$/i, label: 'fichier d\'identifiants' },
  { test: /(^|\/)\.claude\/settings\.local\.json$/, label: 'réglages locaux de Claude Code' },
  { test: /\.local$/, label: 'fichier local (*.local)' },
];

const PATTERNS = [
  { re: /sk-ant-[A-Za-z0-9_-]{20,}/, label: 'clé d\'API Anthropic' },
  { re: /sk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{20,}/, label: 'clé d\'API OpenAI' },
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, label: 'clé d\'accès AWS' },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/, label: 'jeton GitHub' },
  { re: /\bgithub_pat_[A-Za-z0-9_]{30,}/, label: 'jeton GitHub' },
  { re: /\bAIza[0-9A-Za-z_-]{35}/, label: 'clé d\'API Google' },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/, label: 'jeton Slack' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: 'clé privée' },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, label: 'jeton JWT' },
  { re: /_authToken\s*=\s*[^\s$]\S{8,}/, label: 'jeton npm' },
  { re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s\/:@"'`]+:[^\s\/@"'`]+@[^\s\/"'`]+/i, label: 'URL avec identifiants' },
  {
    re: /[A-Za-z0-9_-]*(?:api[_-]?key|secret|token|passw(?:or)?d)[A-Za-z0-9_-]*["']?\s*[:=]\s*["'`][A-Za-z0-9_\-\/+=.]{16,}["'`]/i,
    label: 'secret écrit en dur',
  },
];

function mask(value) {
  if (value.length <= 12) return value.slice(0, 3) + '…';
  return value.slice(0, 8) + '…' + value.slice(-4);
}

function isForbiddenPath(file) {
  const normalized = file.replace(/\\/g, '/');
  for (let i = 0; i < FORBIDDEN_PATHS.length; i++) {
    const rule = FORBIDDEN_PATHS[i];
    if (rule.test.test(normalized) && !(rule.unless && rule.unless.test(normalized))) {
      return rule.label;
    }
  }
  return null;
}

// Renvoie les problèmes trouvés dans un texte : { file, line, label, excerpt }.
function scanText(file, text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.indexOf(IGNORE_MARKER) !== -1) continue;
    for (let j = 0; j < PATTERNS.length; j++) {
      const match = PATTERNS[j].re.exec(line);
      if (match) {
        findings.push({ file: file, line: i + 1, label: PATTERNS[j].label, excerpt: mask(match[0]) });
        break;
      }
    }
  }
  return findings;
}

function git(args) {
  const result = spawnSync('git', args, { maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error('git ' + args.join(' ') + ' : ' + String(result.stderr).trim());
  }
  return result.stdout;
}

function listFiles(all) {
  const out = all
    ? git(['ls-files', '-z'])
    : git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']);
  return String(out).split('\0').filter(Boolean);
}

// Analyse le contenu indexé (pas la copie de travail) de chaque fichier.
function scanRepository(all) {
  const findings = [];
  const warnings = [];
  const files = listFiles(all);
  files.forEach(function (file) {
    const forbidden = isForbiddenPath(file);
    if (forbidden) {
      findings.push({ file: file, line: 0, label: forbidden, excerpt: '' });
      return;
    }
    if (SKIPPED_PATHS.indexOf(file) !== -1) return;
    const content = git(['show', ':' + file]);
    if (content.length > LARGE_FILE_BYTES) {
      warnings.push(file + ' (' + (content.length / 1024 / 1024).toFixed(1) + ' Mo)');
    }
    if (content.indexOf(0) !== -1) return; // fichier binaire
    Array.prototype.push.apply(findings, scanText(file, content.toString('utf8')));
  });
  return { files: files.length, findings: findings, warnings: warnings };
}

function formatReport(report) {
  const lines = [];
  if (report.warnings.length > 0) {
    lines.push('Attention, fichiers volumineux : ' + report.warnings.join(', '));
  }
  if (report.findings.length === 0) {
    lines.push('Aucun secret détecté (' + report.files + ' fichier' + (report.files > 1 ? 's' : '') + ' vérifié' + (report.files > 1 ? 's' : '') + ').');
    return lines.join('\n');
  }
  lines.push('Commit refusé : secrets ou fichiers sensibles détectés.');
  report.findings.forEach(function (f) {
    const where = f.line > 0 ? f.file + ':' + f.line : f.file;
    lines.push('  - ' + where + ' : ' + f.label + (f.excerpt ? ' (' + f.excerpt + ')' : ''));
  });
  lines.push('');
  lines.push('Retire ces données du commit (git restore --staged <fichier>), ou, pour un faux positif,');
  lines.push('ajoute « ' + IGNORE_MARKER + ' » en commentaire sur la ligne concernée.');
  return lines.join('\n');
}

function readStdin() {
  try {
    return require('fs').readFileSync(0, 'utf8');
  } catch (e) {
    return '';
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.indexOf('--claude-hook') !== -1) {
    let command = '';
    try {
      command = String(JSON.parse(readStdin()).tool_input.command || '');
    } catch (e) {
      process.exit(0);
    }
    if (!/\bgit\b[^|;&]*\bcommit\b/.test(command)) process.exit(0);
    const hookReport = scanRepository(false);
    if (hookReport.findings.length > 0) {
      process.stderr.write(formatReport(hookReport) + '\n');
      process.exit(2);
    }
    process.exit(0);
  }

  const report = scanRepository(args.indexOf('--all') !== -1);
  const text = formatReport(report);
  if (report.findings.length > 0) {
    process.stderr.write(text + '\n');
    process.exit(1);
  }
  process.stdout.write(text + '\n');
}

module.exports = { scanText: scanText, isForbiddenPath: isForbiddenPath };

if (require.main === module) main();
