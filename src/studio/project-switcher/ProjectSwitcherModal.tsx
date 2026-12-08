import { useEffect, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Copy,
  Download,
  Trash2,
  Upload,
  X,
  Check,
} from 'lucide-react';
import type { ProjectSummary } from '@shared/types/projects';
import { studioApi } from '../api/studioClient';

interface Props {
  open: boolean;
  projects: ProjectSummary[];
  activeProjectId: string;
  busy?: boolean;
  onClose: () => void;
  onActivate: (id: string) => Promise<void>;
  onCreate: (payload: {
    name: string;
    subtitle?: string;
    template: 'starter' | 'blank';
  }) => Promise<void>;
  onDuplicate: (id: string, name?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onImportZip: (payload: {
    zipBase64: string;
    name?: string;
    fileName?: string;
  }) => Promise<void>;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function ProjectSwitcherModal({
  open,
  projects,
  activeProjectId,
  busy = false,
  onClose,
  onActivate,
  onCreate,
  onDuplicate,
  onDelete,
  onImportZip,
}: Props) {
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [template, setTemplate] = useState<'blank' | 'starter'>('starter');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmDeleteId(null);
      setLocalError(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setLocalError('Please enter a name for the new game cartridge.');
      return;
    }
    setLocalError(null);
    try {
      await onCreate({
        name: trimmed,
        subtitle: newSubtitle.trim() || undefined,
        template,
      });
      setNewName('');
      setNewSubtitle('');
    } catch (err) {
      setLocalError((err as Error).message);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    try {
      const buf = await file.arrayBuffer();
      const zipBase64 = arrayBufferToBase64(buf);
      await onImportZip({
        zipBase64,
        fileName: file.name,
      });
    } catch (err) {
      setLocalError((err as Error).message);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-projects-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-dialog">
        <div className="modal-header">
          <div className="row-gap">
            <FolderKanban size={17} style={{ color: 'var(--gold)' }} />
            <h2 id="modal-projects-title" className="panel-title">
              Game Cartridges &amp; Backups
            </h2>
          </div>
          <button
            type="button"
            id="btn-close-projects-modal"
            className="btn btn-sm btn-icon"
            disabled={busy}
            onClick={onClose}
            aria-label="Close cartridge manager"
          >
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          {localError && <div className="proposal-warning">{localError}</div>}

          <section className="modal-section">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="field-label">Saved Cartridges ({projects.length})</span>
              <span className="text-muted-sm">
                Each cartridge keeps its own World Bible, maps, sprites, dungeons &amp; audio.
              </span>
            </div>

            <div className="project-list">
              {projects.map(project => {
                const isActive = project.id === activeProjectId;
                const isConfirming = confirmDeleteId === project.id;
                return (
                  <div
                    key={project.id}
                    id={`project-row-${project.id}`}
                    className={`project-row ${isActive ? 'active' : ''}`}
                  >
                    <div className="project-row-info">
                      <div className="row-gap">
                        <strong className="project-row-name">{project.name}</strong>
                        {isActive && (
                          <span className="badge badge-emerald">
                            <Check size={11} /> Active
                          </span>
                        )}
                      </div>
                      {project.subtitle && (
                        <div className="project-row-sub">{project.subtitle}</div>
                      )}
                      <div className="project-row-meta">
                        {project.spriteCount ?? 0} sprites · {project.roomCount ?? 0} rooms ·{' '}
                        {project.dungeonCount ?? 0} dungeons · id:{' '}
                        <code>{project.id}</code>
                      </div>
                    </div>

                    <div className="project-row-actions">
                      {!isActive && (
                        <button
                          type="button"
                          id={`btn-activate-project-${project.id}`}
                          className="btn btn-sm btn-sapphire"
                          disabled={busy}
                          onClick={() => onActivate(project.id)}
                        >
                          Switch
                        </button>
                      )}
                      <button
                        type="button"
                        id={`btn-duplicate-project-${project.id}`}
                        className="btn btn-sm"
                        disabled={busy}
                        onClick={() => onDuplicate(project.id)}
                        title="Clone this cartridge"
                      >
                        <Copy size={12} /> Clone
                      </button>
                      <a
                        id={`btn-backup-project-${project.id}`}
                        className="btn btn-sm"
                        href={studioApi.getProjectBackupUrl(project.id)}
                        download={`${project.id}.questforge.zip`}
                        title="Download isolated .questforge.zip backup"
                      >
                        <Download size={12} /> Backup
                      </a>
                      {projects.length > 1 &&
                        (isConfirming ? (
                          <>
                            <button
                              type="button"
                              id={`btn-confirm-delete-project-${project.id}`}
                              className="btn btn-sm btn-ruby"
                              disabled={busy}
                              onClick={async () => {
                                setConfirmDeleteId(null);
                                await onDelete(project.id);
                              }}
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              id={`btn-cancel-delete-project-${project.id}`}
                              className="btn btn-sm"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            id={`btn-delete-project-${project.id}`}
                            className="btn btn-sm btn-ruby"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(project.id)}
                            title="Delete cartridge permanently"
                          >
                            <Trash2 size={12} />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <form className="modal-section modal-form-card" onSubmit={handleCreateSubmit}>
            <div className="field-label" style={{ marginBottom: 8 }}>
              New Cartridge
            </div>
            <div className="modal-form-grid">
              <label className="field-stack">
                <span className="field-hint">Game Title</span>
                <input
                  id="input-new-project-name"
                  type="text"
                  className="input"
                  value={newName}
                  disabled={busy}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="e.g. Skyward Spire"
                />
              </label>
              <label className="field-stack">
                <span className="field-hint">Subtitle (Optional)</span>
                <input
                  id="input-new-project-subtitle"
                  type="text"
                  className="input"
                  value={newSubtitle}
                  disabled={busy}
                  onChange={e => setNewSubtitle(e.target.value)}
                  placeholder="e.g. Chapter I"
                />
              </label>
            </div>
            <div className="row-between" style={{ marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
              <label className="row-gap" style={{ fontSize: 12 }}>
                <span>Starter Template:</span>
                <select
                  id="select-new-project-template"
                  className="input"
                  style={{ width: 'auto', minWidth: 230 }}
                  value={template}
                  disabled={busy}
                  onChange={e => setTemplate(e.target.value as 'starter' | 'blank')}
                >
                  <option value="starter">Clone Chronicles of Mosslight Starter</option>
                  <option value="blank">Blank Hero + 1 Starting Room</option>
                </select>
              </label>
              <button
                type="submit"
                id="btn-create-project"
                className="btn btn-sm btn-gold"
                disabled={busy}
              >
                <Plus size={13} /> Create Cartridge
              </button>
            </div>
          </form>

          <section className="modal-section modal-form-card">
            <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div className="field-label">Restore from .questforge.zip Backup</div>
                <div className="text-muted-sm">
                  Imports a backed-up cartridge as a new active project without overwriting
                  existing ones.
                </div>
              </div>
              <label className="btn btn-sm btn-sapphire" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Import .questforge.zip
                <input
                  id="input-import-project-zip"
                  type="file"
                  accept=".zip,.questforge.zip"
                  disabled={busy}
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
