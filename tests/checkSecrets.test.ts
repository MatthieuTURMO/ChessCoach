import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

interface Finding {
  file: string;
  line: number;
  label: string;
  excerpt: string;
}

const require = createRequire(import.meta.url);
const { scanText, isForbiddenPath } = require('../scripts/check-secrets.cjs') as {
  scanText: (file: string, text: string) => Finding[];
  isForbiddenPath: (file: string) => string | null;
};

// Les fausses clés sont assemblées à l'exécution pour que ce fichier de test
// ne soit pas lui-même signalé par le scanner.
const fake = (...parts: string[]) => parts.join('');
const filler = 'aB3dE5fG7hJ9kL1mN2pQ4rS6tU8vW0xY';

describe('détection des secrets', () => {
  const cases: [string, string][] = [
    ['clé d\'API Anthropic', `const key = "${fake('sk-', 'ant-', 'api03-', filler)}";`],
    ['clé d\'API OpenAI', `OPENAI=${fake('sk-', 'proj-', filler)}`],
    ['clé d\'accès AWS', `aws = ${fake('AKIA', 'IOSFODNN7EXAMPLE')}`],
    ['jeton GitHub', `token ${fake('ghp', '_', filler, '1234')}`],
    ['clé d\'API Google', `k=${fake('AIza', 'SyD', filler)}`],
    ['jeton Slack', fake('xox', 'b-', '1234567890-abcdef')],
    ['clé privée', fake('-----BEGIN ', 'RSA PRIVATE', ' KEY-----')],
    ['jeton JWT', fake('eyJ', 'hbGciOiJIUzI1NiJ9', '.eyJ', 'zdWIiOiIxMjM0NTY3ODkwIn0', '.abcdefghijklmnop')],
    ['URL avec identifiants', fake('postgres://', 'admin:hunter2', '@db.example.com/prod')],
    ['secret écrit en dur', `const apiKey = '${fake('Zt9', filler)}';`],
    ['secret écrit en dur', `"password": "${fake('Pa55', 'w0rdTresLong!!').replace('!!', 'xx')}"`],
  ];

  it.each(cases)('détecte : %s', (label, line) => {
    const findings = scanText('exemple.ts', `ligne sûre\n${line}\n`);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: 'exemple.ts', line: 2, label });
  });

  it('masque la valeur dans le rapport', () => {
    const secret = fake('sk-', 'ant-', filler);
    const [finding] = scanText('a.ts', secret);
    expect(finding?.excerpt).not.toContain(secret);
    expect(finding?.excerpt).toContain('…');
  });

  it('ignore une ligne marquée secret-scan:ignore', () => {
    const line = `const exemple = "${fake('sk-', 'ant-', filler)}"; // ${'secret-scan'}:ignore`;
    expect(scanText('a.ts', line)).toEqual([]);
  });

  it('ne signale pas le code ordinaire du projet', () => {
    const files = [
      'src/ui/useBoardKeyboard.ts',
      'src/i18n/fr.ts',
      'src/domain/chess/position.ts',
      'scripts/check-secrets.cjs',
      'README.md',
    ];
    for (const file of files) {
      expect(scanText(file, fs.readFileSync(file, 'utf8'))).toEqual([]);
    }
  });

  it('ne signale pas une FEN ni une clé de position', () => {
    const text = [
      'const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";',
      'const key = positionKey(fen);',
      'const tokenCount = countTokens(text);',
    ].join('\n');
    expect(scanText('a.ts', text)).toEqual([]);
  });
});

describe('chemins interdits', () => {
  it.each([
    '.env',
    '.env.production',
    'config/.env.local',
    'certs/server.pem',
    'secret.key',
    'id_rsa',
    '.ssh/id_ed25519.pub',
    'credentials.json',
    'google-credentials-prod.json',
    '.claude/settings.local.json',
    'vite.config.local',
  ])('refuse %s', (file) => {
    expect(isForbiddenPath(file)).not.toBeNull();
  });

  it.each(['.env.example', 'src/ui/useBoardKeyboard.ts', '.claude/settings.json', 'package.json'])(
    'accepte %s',
    (file) => {
      expect(isForbiddenPath(file)).toBeNull();
    },
  );
});
