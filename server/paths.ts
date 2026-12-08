import fs from 'node:fs';
import path from 'node:path';
import type { ProjectSummary } from '@shared/types/projects';

export const ROOT_DIR = path.resolve(import.meta.dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const PROJECTS_ROOT_DIR = path.join(DATA_DIR, 'projects');
export const PROJECTS_REGISTRY_PATH = path.join(DATA_DIR, 'projects.json');
export const PUBLIC_GAME_DATA_DIR = path.join(ROOT_DIR, 'public', 'game-data');
export const DIST_PLAY_DIR = path.join(DATA_DIR, 'dist-play-cache');

export const DEFAULT_PROJECT_ID = 'chronicles_of_mosslight';

export interface ProjectPaths {
  projectId: string;
  projectDir: string;
  dbPath: string;
  rawCacheDir: string;
  draftPreviewsDir: string;
  draftAudioDir: string;
  projectGameDataDir: string;
}

interface ProjectsRegistryFile {
  activeProjectId: string;
  projects: ProjectSummary[];
}

export function safeSegment(value: unknown, fallback: string): string {
  const cleaned = String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function getProjectPaths(projectId: string): ProjectPaths {
  const safeId = safeSegment(projectId, DEFAULT_PROJECT_ID);
  const projectDir = path.join(PROJECTS_ROOT_DIR, safeId);
  return {
    projectId: safeId,
    projectDir,
    dbPath: path.join(projectDir, 'studio.db'),
    rawCacheDir: path.join(projectDir, 'raw-cache'),
    draftPreviewsDir: path.join(projectDir, 'draft-previews'),
    draftAudioDir: path.join(projectDir, 'draft-audio'),
    projectGameDataDir: path.join(projectDir, 'game-data'),
  };
}

export function ensureProjectDirectories(projectId: string): ProjectPaths {
  const paths = getProjectPaths(projectId);
  for (const dir of [
    DATA_DIR,
    PROJECTS_ROOT_DIR,
    paths.projectDir,
    paths.rawCacheDir,
    paths.draftPreviewsDir,
    path.join(paths.draftPreviewsDir, 'tilesets'),
    paths.draftAudioDir,
    paths.projectGameDataDir,
    path.join(paths.projectGameDataDir, 'sprites'),
    path.join(paths.projectGameDataDir, 'tilesets'),
    path.join(paths.projectGameDataDir, 'maps'),
    path.join(paths.projectGameDataDir, 'dungeons'),
    path.join(paths.projectGameDataDir, 'audio', 'music'),
    PUBLIC_GAME_DATA_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return paths;
}

function copyDirIfExists(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

export function ensureProjectsInitialized(): ProjectsRegistryFile {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PROJECTS_ROOT_DIR, { recursive: true });

  if (!fs.existsSync(PROJECTS_REGISTRY_PATH)) {
    const now = new Date().toISOString();
    const defaultPaths = ensureProjectDirectories(DEFAULT_PROJECT_ID);

    // Zero-loss migration from single-DB layout
    const legacyDb = path.join(DATA_DIR, 'studio.db');
    if (fs.existsSync(legacyDb)) {
      fs.copyFileSync(legacyDb, defaultPaths.dbPath);
      for (const suffix of ['-wal', '-shm']) {
        if (fs.existsSync(`${legacyDb}${suffix}`)) {
          fs.copyFileSync(`${legacyDb}${suffix}`, `${defaultPaths.dbPath}${suffix}`);
        }
      }
      copyDirIfExists(path.join(DATA_DIR, 'raw-cache'), defaultPaths.rawCacheDir);
      copyDirIfExists(path.join(DATA_DIR, 'draft-previews'), defaultPaths.draftPreviewsDir);
      copyDirIfExists(path.join(DATA_DIR, 'draft-audio'), defaultPaths.draftAudioDir);
      copyDirIfExists(PUBLIC_GAME_DATA_DIR, defaultPaths.projectGameDataDir);

      // Remove legacy root studio.db* files so one source of truth remains
      for (const suffix of ['', '-wal', '-shm']) {
        if (fs.existsSync(`${legacyDb}${suffix}`)) {
          fs.rmSync(`${legacyDb}${suffix}`, { force: true });
        }
      }
    }

    const initial: ProjectsRegistryFile = {
      activeProjectId: DEFAULT_PROJECT_ID,
      projects: [
        {
          id: DEFAULT_PROJECT_ID,
          name: 'Chronicles of Mosslight',
          subtitle: 'A 16-Bit Action RPG Starter World',
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
    writeRegistry(initial);
    return initial;
  }

  const parsed = JSON.parse(
    fs.readFileSync(PROJECTS_REGISTRY_PATH, 'utf8'),
  ) as ProjectsRegistryFile;
  if (!parsed.projects || parsed.projects.length === 0) {
    const now = new Date().toISOString();
    parsed.activeProjectId = DEFAULT_PROJECT_ID;
    parsed.projects = [
      {
        id: DEFAULT_PROJECT_ID,
        name: 'Chronicles of Mosslight',
        subtitle: 'A 16-Bit Action RPG Starter World',
        createdAt: now,
        updatedAt: now,
      },
    ];
    writeRegistry(parsed);
  }
  ensureProjectDirectories(parsed.activeProjectId);
  return parsed;
}

function writeRegistry(reg: ProjectsRegistryFile): void {
  const tmp = `${PROJECTS_REGISTRY_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(reg, null, 2));
  fs.renameSync(tmp, PROJECTS_REGISTRY_PATH);
}

export function getActiveProjectId(): string {
  return ensureProjectsInitialized().activeProjectId;
}

export function setActiveProjectId(projectId: string): void {
  const reg = ensureProjectsInitialized();
  const safeId = safeSegment(projectId, DEFAULT_PROJECT_ID);
  if (!reg.projects.some(p => p.id === safeId)) {
    throw new Error(`Project "${safeId}" does not exist.`);
  }
  reg.activeProjectId = safeId;
  writeRegistry(reg);
  ensureProjectDirectories(safeId);
}

export function listProjectMetas(): ProjectSummary[] {
  return ensureProjectsInitialized().projects;
}

export function upsertProjectMeta(meta: ProjectSummary): ProjectSummary[] {
  const reg = ensureProjectsInitialized();
  const idx = reg.projects.findIndex(p => p.id === meta.id);
  if (idx >= 0) {
    reg.projects[idx] = { ...reg.projects[idx], ...meta };
  } else {
    reg.projects.push(meta);
  }
  writeRegistry(reg);
  return reg.projects;
}

export function removeProjectMeta(projectId: string): ProjectsRegistryFile {
  const reg = ensureProjectsInitialized();
  reg.projects = reg.projects.filter(p => p.id !== projectId);
  if (reg.activeProjectId === projectId && reg.projects.length > 0) {
    reg.activeProjectId = reg.projects[0].id;
  }
  writeRegistry(reg);
  return reg;
}

export function getActivePaths(): ProjectPaths {
  return ensureProjectDirectories(getActiveProjectId());
}

export function ensureStudioDirectories(): void {
  ensureProjectDirectories(getActiveProjectId());
}
