import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';
import { build as viteBuild } from 'vite';
import { studioDb } from '../db/schema';
import { DIST_PLAY_DIR, ROOT_DIR, getActivePaths, safeSegment } from '../paths';
import { exportGameData } from './exporter';

function collectDirFiles(
  dir: string,
  zipPrefix: string,
  out: Record<string, Uint8Array>,
): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const zipKey = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectDirFiles(full, zipKey, out);
    } else if (entry.isFile()) {
      out[zipKey] = new Uint8Array(fs.readFileSync(full));
    }
  }
}

export async function buildShareableWebZip(): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const report = exportGameData();
  if (!report.ok) {
    throw new Error(`Export audit failed: ${report.errors.join('; ')}`);
  }

  const paths = getActivePaths();
  const bible = studioDb.getWorldBible();
  const slug = safeSegment(bible?.title || paths.projectId, 'quest_forge_game');

  await viteBuild({
    configFile: path.join(ROOT_DIR, 'vite.config.ts'),
    mode: 'play',
    base: './',
    logLevel: 'warn',
    build: {
      outDir: DIST_PLAY_DIR,
      emptyOutDir: true,
      copyPublicDir: false,
    },
  });

  const zipFiles: Record<string, Uint8Array> = {};
  collectDirFiles(DIST_PLAY_DIR, '', zipFiles);
  collectDirFiles(paths.projectGameDataDir, 'game-data', zipFiles);

  const readme = [
    `${bible?.title || 'Quest Forge Adventure'} — Playable Web Cartridge`,
    '====================================================',
    '',
    'This folder is a self-contained static web game exported from Quest Forge.',
    'It needs NO backend server and NO API keys.',
    '',
    'How to play locally:',
    '  1. Extract this zip folder.',
    '  2. Serve the folder over HTTP (browsers block fetch() on file:// URLs):',
    '     • Python: python3 -m http.server 8080',
    '     • Node:   npx serve .',
    '  3. Or upload the extracted folder directly to Netlify Drop, GitHub Pages, or Itch.io (HTML5)!',
    '',
    'Controls:',
    '  WASD / Arrow Keys : Move & Hop Ledges',
    '  Space / J         : Sword Slash',
    '  K / X             : Sub-Item (Boomerang)',
    '  E / Enter         : Talk, Read Signs, Open Chests, Lift & Throw Pots',
    '  Gamepad           : Supported automatically',
  ].join('\n');

  zipFiles['README.txt'] = Buffer.from(readme, 'utf8');

  const zipped = zipSync(zipFiles, { level: 6 });
  return {
    buffer: Buffer.from(zipped),
    fileName: `${slug}-playable-web.zip`,
  };
}
