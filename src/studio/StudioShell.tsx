import { useCallback, useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Image as ImageIcon,
  Castle,
  Music,
  BookOpen,
  Gamepad2,
  UploadCloud,
  Download,
  FolderKanban,
  Bot,
  Compass,
} from 'lucide-react';
import type { WorldBible } from '@shared/types/worldBible';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import type { RoomData } from '@shared/types/maps';
import type { DungeonGraph } from '@shared/types/dungeons';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import type { ProjectsRegistryResponse } from '@shared/types/projects';
import {
  compileSlidersToZzfx,
} from '@shared/types/audio';
import type {
  AssistantChatMessage,
  DraftSpriteProposal,
  ProposalCardPayload,
} from '@shared/types/assistant';
import { studioApi } from './api/studioClient';
import { MapBuilderView } from './map-builder/MapBuilderView';
import { SpriteDesignerView } from './sprite-designer/SpriteDesignerView';
import { DungeonDesignerView } from './quest-dungeon/DungeonDesignerView';
import { SoundDesignerView } from './sound-designer/SoundDesignerView';
import { WorldBibleView } from './world-bible/WorldBibleView';
import { StandaloneGameView } from './StandaloneGameView';
import { AssistantDrawer } from './assistant/AssistantDrawer';
import { ProjectSwitcherModal } from './project-switcher/ProjectSwitcherModal';

type StudioTab = 'maps' | 'sprites' | 'dungeons' | 'audio' | 'world-bible' | 'play';

export function StudioShell() {
  const [activeTab, setActiveTab] = useState<StudioTab>('maps');
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [health, setHealth] = useState<{ geminiConfigured: boolean; rembgOnline: boolean } | null>(
    null,
  );
  const [projectsState, setProjectsState] = useState<ProjectsRegistryResponse | null>(null);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [projectBusy, setProjectBusy] = useState(false);
  const [exportingWebZip, setExportingWebZip] = useState(false);

  const [worldBible, setWorldBible] = useState<WorldBible | null>(null);
  const [sprites, setSprites] = useState<SpriteAssetRecord[]>([]);
  const [tilesets, setTilesets] = useState<TilesetAssetRecord[]>([]);
  const [rooms, setRooms] = useState<RoomData[]>([]);
  const [dungeons, setDungeons] = useState<DungeonGraph[]>([]);
  const [music, setMusic] = useState<MusicTrackRecord[]>([]);
  const [sfx, setSfx] = useState<SfxPatchRecord[]>([]);
  const [chats, setChats] = useState<AssistantChatMessage[]>([]);

  const [activeRoomId, setActiveRoomId] = useState('overworld_0_0');
  const [activeSpriteId, setActiveSpriteId] = useState('hero_tunic');
  const [activeDungeonId, setActiveDungeonId] = useState('dungeon_mosslight');
  const [activeSfxId, setActiveSfxId] = useState('sword_slash');

  const [dirtyByTab, setDirtyByTab] = useState<{
    maps: boolean;
    sprites: boolean;
    dungeons: boolean;
  }>({ maps: false, sprites: false, dungeons: false });

  const [pendingSpriteProposal, setPendingSpriteProposal] = useState<DraftSpriteProposal | null>(
    null,
  );
  const [pendingMapSnapshot, setPendingMapSnapshot] = useState<{
    imageDataUrl: string;
    room: RoomData;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const hasUnsavedChanges = dirtyByTab.maps || dirtyByTab.sprites || dirtyByTab.dungeons;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleMapsDirtyChange = useCallback((dirty: boolean) => {
    setDirtyByTab(prev => (prev.maps === dirty ? prev : { ...prev, maps: dirty }));
  }, []);
  const handleSpritesDirtyChange = useCallback((dirty: boolean) => {
    setDirtyByTab(prev => (prev.sprites === dirty ? prev : { ...prev, sprites: dirty }));
  }, []);
  const handleDungeonsDirtyChange = useCallback((dirty: boolean) => {
    setDirtyByTab(prev => (prev.dungeons === dirty ? prev : { ...prev, dungeons: dirty }));
  }, []);

  const loadAll = useCallback(async (opts?: { resetSelections?: boolean }) => {
    const [h, proj, wb, sp, ts, rm, dg, aud, ch] = await Promise.all([
      studioApi.getHealth(),
      studioApi.listProjects(),
      studioApi.getWorldBible(),
      studioApi.listSprites(),
      studioApi.listTilesets(),
      studioApi.listRooms(),
      studioApi.listDungeons(),
      studioApi.listAudio(),
      studioApi.listChatHistory(),
    ]);
    const dgGraphs = dg.map(d => d.dungeon);
    setHealth(h);
    setProjectsState(proj);
    setWorldBible(wb);
    setSprites(sp);
    setTilesets(ts);
    setRooms(rm);
    setDungeons(dgGraphs);
    setMusic(aud.music);
    setSfx(aud.sfx);
    setChats(ch);

    if (opts?.resetSelections) {
      setActiveRoomId(wb.startRoomId || rm[0]?.id || 'overworld_0_0');
      setActiveSpriteId(sp.find(s => s.id === 'hero_tunic')?.id || sp[0]?.id || 'hero_tunic');
      setActiveDungeonId(dgGraphs[0]?.id || '');
      setActiveSfxId(aud.sfx[0]?.id || 'sword_slash');
      setDirtyByTab({ maps: false, sprites: false, dungeons: false });
      setPendingSpriteProposal(null);
      setPendingMapSnapshot(null);
    } else {
      setActiveRoomId(prev =>
        rm.some(r => r.id === prev) ? prev : (wb.startRoomId || rm[0]?.id || prev),
      );
      setActiveSpriteId(prev =>
        sp.some(s => s.id === prev) ? prev : (sp.find(s => s.id === 'hero_tunic')?.id || sp[0]?.id || prev),
      );
      setActiveDungeonId(prev =>
        dgGraphs.some(d => d.id === prev) ? prev : (dgGraphs[0]?.id || prev),
      );
      setActiveSfxId(prev =>
        aud.sfx.some(x => x.id === prev) ? prev : (aud.sfx[0]?.id || prev),
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const attemptBoot = async () => {
      try {
        await loadAll();
        if (!cancelled) {
          setBootError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setBootError((err as Error).message || 'Waiting for Studio API on port 3001...');
          timer = setTimeout(attemptBoot, 1500);
        }
      }
    };

    void attemptBoot();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loadAll]);

  const activeProjectId = projectsState?.activeProjectId || 'chronicles_of_mosslight';
  const activeProject = projectsState?.projects.find(p => p.id === activeProjectId);

  const runCartridgeSwitch = async (
    action: () => Promise<ProjectsRegistryResponse>,
    successMsg: (res: ProjectsRegistryResponse) => string,
    closeModal = true,
  ) => {
    setProjectBusy(true);
    try {
      const reg = await action();
      setProjectsState(reg);
      await loadAll({ resetSelections: true });
      if (closeModal) setProjectsModalOpen(false);
      showToast(successMsg(reg));
    } catch (err) {
      showToast(`Cartridge error: ${(err as Error).message}`);
      throw err;
    } finally {
      setProjectBusy(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const report = await studioApi.exportBundle();
      await loadAll();
      showToast(
        `Published ${report.exportedSprites} sprites, ${report.exportedRooms} rooms, ${report.exportedDungeons} dungeons & ${report.exportedMusic} tracks!`,
      );
    } catch (err) {
      showToast(`Export error: ${(err as Error).message}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadShareableZip = async () => {
    setExportingWebZip(true);
    try {
      const resp = await fetch(studioApi.getShareableZipUrl());
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: resp.statusText }));
        throw new Error(err.error || `Export failed (${resp.status})`);
      }
      const blob = await resp.blob();
      const disposition = resp.headers.get('Content-Disposition') || '';
      const match = /filename="?([^"]+)"?/i.exec(disposition);
      const fileName = match?.[1] || `${activeProjectId}-playable-web.zip`;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      showToast(`Downloaded shareable web build "${fileName}"!`);
    } catch (err) {
      showToast(`Shareable Web .zip error: ${(err as Error).message}`);
    } finally {
      setExportingWebZip(false);
    }
  };

  const handleSaveWorldBible = async (next: WorldBible) => {
    const saved = await studioApi.saveWorldBible(next);
    setWorldBible(saved);
    try {
      setProjectsState(await studioApi.listProjects());
    } catch {
      // Non-fatal if metadata sync refresh fails
    }
    return saved;
  };

  const handleLoadProposal = async (proposal: ProposalCardPayload) => {
    if (proposal.kind === 'draft_asset_prompt') {
      setPendingSpriteProposal(proposal);
      setActiveTab('sprites');
      showToast(`Loaded "${proposal.name}" into Sprite Designer!`);
      return;
    }

    if (proposal.kind === 'generate_dungeon_layout') {
      const res = await studioApi.applyDungeonProposal(proposal.graph);
      const [dg, rm] = await Promise.all([studioApi.listDungeons(), studioApi.listRooms()]);
      setDungeons(dg.map(d => d.dungeon));
      setRooms(rm);
      setActiveDungeonId(res.dungeon.id);
      setActiveTab('dungeons');
      showToast(`Loaded dungeon "${res.dungeon.name}" (${res.dungeon.nodes.length} rooms) into Designer!`);
      return;
    }

    if (proposal.kind === 'write_npc_dialog') {
      const targetRoomId = proposal.roomId || activeRoomId || 'overworld_0_0';
      const room = rooms.find(r => r.id === targetRoomId) || rooms[0];
      if (room) {
        const updatedEntities = room.entities.map(e =>
          e.npcId === proposal.npcId ? { ...e, dialogLines: proposal.dialogLines } : e,
        );
        await studioApi.saveRoom({ ...room, entities: updatedEntities });
        setRooms(await studioApi.listRooms());
      }
      if (worldBible) {
        const nextNpcs = worldBible.npcs.map(n =>
          n.id === proposal.npcId ? { ...n, defaultDialog: proposal.dialogLines } : n,
        );
        await handleSaveWorldBible({ ...worldBible, npcs: nextNpcs });
      }
      setActiveTab('dungeons');
      showToast(`Updated ${proposal.npcName}'s dialog in World Bible & Room!`);
      return;
    }

    if (proposal.kind === 'design_sfx_patch') {
      const id = `sfx_${proposal.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const saved = await studioApi.saveSfx(id, {
        name: proposal.name,
        prompt: proposal.prompt,
        category: proposal.category,
        sliders: proposal.sliders,
        zzfx: compileSlidersToZzfx(proposal.sliders),
        jingleNotes: proposal.jingleNotes || [],
      });
      const aud = await studioApi.listAudio();
      setSfx(aud.sfx);
      setActiveSfxId(saved.id);
      setActiveTab('audio');
      showToast(`Loaded "${saved.name}" into Sound Studio!`);
    }
  };

  if (!worldBible) {
    return (
      <div className="play-stage">
        <strong style={{ fontFamily: 'var(--font-pixel)' }}>Booting Quest Forge Studio...</strong>
        {bootError && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 440 }}>
              Waiting for Studio API to finish seeding ({bootError}). Retrying automatically...
            </span>
            <button
              type="button"
              id="btn-retry-studio-boot"
              className="btn"
              onClick={() => {
                void loadAll()
                  .then(() => setBootError(null))
                  .catch(err => setBootError((err as Error).message || 'Unable to reach Studio API'));
              }}
            >
              Retry Now
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="studio-shell">
      <header className="studio-topbar">
        <div className="row-gap">
          <div className="brand-block">
            <div className="brand-crest">
              <Compass size={18} />
            </div>
            <div>
              <h1 className="brand-title">Quest Forge</h1>
              <span className="brand-subtitle">{worldBible.title}</span>
            </div>
          </div>

          <button
            type="button"
            id="btn-open-projects"
            className="project-pill-btn"
            onClick={() => setProjectsModalOpen(true)}
            title="Switch, clone, backup or import game cartridges"
          >
            <FolderKanban size={13} style={{ color: 'var(--gold)' }} />
            <span>{activeProject?.name || worldBible.title}</span>
          </button>
        </div>

        <nav className="studio-nav" aria-label="Studio Editors">
          <button
            type="button"
            id="tab-maps"
            className={`nav-tab ${activeTab === 'maps' ? 'active' : ''}`}
            onClick={() => setActiveTab('maps')}
          >
            <MapIcon size={14} /> Map Builder
          </button>
          <button
            type="button"
            id="tab-sprites"
            className={`nav-tab ${activeTab === 'sprites' ? 'active' : ''}`}
            onClick={() => setActiveTab('sprites')}
          >
            <ImageIcon size={14} /> Sprite Designer
          </button>
          <button
            type="button"
            id="tab-dungeons"
            className={`nav-tab ${activeTab === 'dungeons' ? 'active' : ''}`}
            onClick={() => setActiveTab('dungeons')}
          >
            <Castle size={14} /> Quest &amp; Dungeon
          </button>
          <button
            type="button"
            id="tab-audio"
            className={`nav-tab ${activeTab === 'audio' ? 'active' : ''}`}
            onClick={() => setActiveTab('audio')}
          >
            <Music size={14} /> Sound &amp; Music
          </button>
          <button
            type="button"
            id="tab-world-bible"
            className={`nav-tab ${activeTab === 'world-bible' ? 'active' : ''}`}
            onClick={() => setActiveTab('world-bible')}
          >
            <BookOpen size={14} /> World Bible
          </button>
          <button
            type="button"
            id="tab-play"
            className={`nav-tab ${activeTab === 'play' ? 'active' : ''}`}
            onClick={() => setActiveTab('play')}
          >
            <Gamepad2 size={14} /> Play Game
          </button>
        </nav>

        <div className="topbar-actions">
          <div
            className="status-chip"
            title={
              health?.geminiConfigured
                ? 'Gemini API connected'
                : 'Local procedural preview active — add GEMINI_API_KEY for cloud generation'
            }
          >
            <span className={`status-dot ${health?.geminiConfigured ? 'online' : ''}`} />
            {health?.geminiConfigured ? 'Gemini Live' : 'Local Preview'}
          </div>

          <button
            type="button"
            id="btn-toggle-assistant"
            className={`btn btn-sm ${assistantOpen ? 'btn-sapphire' : ''}`}
            onClick={() => setAssistantOpen(v => !v)}
          >
            <Bot size={13} /> Co-Designer
          </button>

          <button
            type="button"
            id="btn-publish-game"
            className="btn btn-sm btn-gold"
            disabled={publishing}
            onClick={handlePublish}
          >
            <UploadCloud size={13} /> {publishing ? 'Publishing...' : 'Publish to Game'}
          </button>

          <button
            type="button"
            id="btn-download-web-zip"
            className="btn btn-sm btn-emerald"
            disabled={exportingWebZip}
            onClick={handleDownloadShareableZip}
            title="Download self-contained playable HTML5 bundle (.zip)"
          >
            <Download size={13} /> {exportingWebZip ? 'Building .zip...' : 'Export Web .zip'}
          </button>
        </div>
      </header>

      <div className="studio-body">
        <main className="studio-main" key={activeProjectId}>
          {activeTab === 'maps' && (
            <MapBuilderView
              rooms={rooms}
              activeRoomId={activeRoomId}
              onSelectRoom={setActiveRoomId}
              onRoomsChanged={async () => setRooms(await studioApi.listRooms())}
              sprites={sprites}
              tilesets={tilesets}
              worldBible={worldBible}
              music={music}
              sfx={sfx}
              onScoreMapSnapshot={(imageDataUrl, room) => {
                setPendingMapSnapshot({ imageDataUrl, room });
                setActiveTab('audio');
                showToast(`Attached snapshot of "${room.name}" to Lyria 3.5!`);
              }}
              onDirtyChange={handleMapsDirtyChange}
              onToast={showToast}
            />
          )}

          {activeTab === 'sprites' && (
            <SpriteDesignerView
              worldBible={worldBible}
              sprites={sprites}
              selectedSpriteId={activeSpriteId}
              onSelectSprite={setActiveSpriteId}
              onSpritesChanged={async () => setSprites(await studioApi.listSprites())}
              tilesets={tilesets}
              activeRoomName={(rooms.find(r => r.id === activeRoomId) || rooms[0])?.name}
              onTilesetsChanged={async () => setTilesets(await studioApi.listTilesets())}
              onApplyTilesetToActiveRoom={async tilesetId => {
                const targetRoom = rooms.find(r => r.id === activeRoomId) || rooms[0];
                if (!targetRoom) return;
                await studioApi.saveRoom({ ...targetRoom, tilesetId });
                setRooms(await studioApi.listRooms());
                setActiveTab('maps');
                showToast(`Applied autotile sheet to "${targetRoom.name}"!`);
              }}
              pendingProposal={pendingSpriteProposal}
              onClearProposal={() => setPendingSpriteProposal(null)}
              onDirtyChange={handleSpritesDirtyChange}
              onToast={showToast}
            />
          )}

          {activeTab === 'dungeons' && (
            <DungeonDesignerView
              dungeons={dungeons}
              activeDungeonId={activeDungeonId}
              onSelectDungeon={setActiveDungeonId}
              onDungeonsChanged={async () =>
                setDungeons((await studioApi.listDungeons()).map(d => d.dungeon))
              }
              rooms={rooms}
              onSaveRoom={async room => {
                await studioApi.saveRoom(room);
                setRooms(await studioApi.listRooms());
                showToast(`Saved triggers for "${room.name}"`);
              }}
              onJumpToRoom={roomId => {
                setActiveRoomId(roomId);
                setActiveTab('maps');
              }}
              worldBible={worldBible}
              onSaveWorldBible={async next => {
                await handleSaveWorldBible(next);
                showToast('Synced NPC dialog to World Bible!');
              }}
              onDirtyChange={handleDungeonsDirtyChange}
              onToast={showToast}
            />
          )}

          {activeTab === 'audio' && (
            <SoundDesignerView
              music={music}
              sfx={sfx}
              rooms={rooms}
              selectedSfxId={activeSfxId}
              onSelectSfx={setActiveSfxId}
              pendingSnapshot={pendingMapSnapshot}
              onClearSnapshot={() => setPendingMapSnapshot(null)}
              onAudioChanged={async () => {
                const aud = await studioApi.listAudio();
                setMusic(aud.music);
                setSfx(aud.sfx);
              }}
              onSaveRoom={async room => {
                await studioApi.saveRoom(room);
                setRooms(await studioApi.listRooms());
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'world-bible' && (
            <WorldBibleView
              worldBible={worldBible}
              onSaveWorldBible={async next => {
                await handleSaveWorldBible(next);
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'play' && (
            <StandaloneGameView
              title={worldBible.title}
              fallbackManifest={{
                version: 1,
                exportedAt: new Date().toISOString(),
                worldBible,
                sprites: Object.fromEntries(sprites.map(s => [s.id, s])),
                tilesets: Object.fromEntries(tilesets.map(t => [t.id, t])),
                rooms: Object.fromEntries(rooms.map(r => [r.id, r])),
                dungeons: Object.fromEntries(dungeons.map(d => [d.id, d])),
                music,
                sfx: Object.fromEntries(sfx.map(p => [p.id, p])),
              }}
            />
          )}
        </main>

        <AssistantDrawer
          key={`assistant-${activeProjectId}`}
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
          messages={chats}
          onMessagesChanged={async () => setChats(await studioApi.listChatHistory())}
          editorContext={{
            activeTab,
            activeRoomId,
            activeSpriteId,
            activeDungeonId,
          }}
          onLoadProposal={handleLoadProposal}
          onToast={showToast}
        />
      </div>

      <ProjectSwitcherModal
        open={projectsModalOpen}
        projects={projectsState?.projects || []}
        activeProjectId={activeProjectId}
        busy={projectBusy}
        onClose={() => setProjectsModalOpen(false)}
        onActivate={id =>
          runCartridgeSwitch(
            () => studioApi.activateProject(id),
            reg => {
              const target = reg.projects.find(p => p.id === reg.activeProjectId);
              return `Switched to "${target?.name || id}"!`;
            },
          )
        }
        onCreate={payload =>
          runCartridgeSwitch(
            () => studioApi.createProject(payload),
            reg => {
              const target = reg.projects.find(p => p.id === reg.activeProjectId);
              return `Created cartridge "${target?.name || payload.name}"!`;
            },
          )
        }
        onDuplicate={(id, name) =>
          runCartridgeSwitch(
            () => studioApi.duplicateProject(id, name),
            reg => {
              const target = reg.projects.find(p => p.id === reg.activeProjectId);
              return `Cloned cartridge "${target?.name || id}"!`;
            },
          )
        }
        onDelete={id =>
          runCartridgeSwitch(
            () => studioApi.deleteProject(id),
            () => 'Deleted cartridge.',
            false,
          )
        }
        onImportZip={payload =>
          runCartridgeSwitch(
            () => studioApi.importProjectZip(payload),
            reg => {
              const target = reg.projects.find(p => p.id === reg.activeProjectId);
              return `Imported "${target?.name || 'cartridge'}" from .questforge.zip!`;
            },
          )
        }
      />

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
