import type { MusicTrackRecord } from '@shared/types/audio';

function normalizeMusicUrl(url: string): string {
  return url.startsWith('/game-data/') ? `.${url}` : url;
}

export class MusicDirector {
  private tracks = new Map<string, MusicTrackRecord>();
  private audio: HTMLAudioElement | null = null;
  private currentTrackId: string | null = null;
  private volume = 0.28;
  public muted = false;

  setTracks(list: MusicTrackRecord[]): void {
    this.tracks.clear();
    for (const t of list) {
      this.tracks.set(t.id, t);
    }
  }

  playTrack(trackId: string | null): void {
    if (!trackId || this.muted) {
      this.stop();
      return;
    }
    if (this.currentTrackId === trackId && this.audio && !this.audio.paused) {
      return;
    }
    const track = this.tracks.get(trackId);
    if (!track) return;

    const resolvedUrl = normalizeMusicUrl(track.audioUrl);
    this.currentTrackId = trackId;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
    }
    this.audio.volume = this.volume;
    const cleanCheck = resolvedUrl.replace(/^\.\//, '/');
    if (!this.audio.src.endsWith(cleanCheck)) {
      this.audio.src = resolvedUrl;
    }
    this.audio.play().catch(() => {
      // Browser autoplay restriction until user interacts
    });
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    } else if (this.currentTrackId) {
      const id = this.currentTrackId;
      this.currentTrackId = null;
      this.playTrack(id);
    }
  }

  stop(): void {
    if (this.audio) {
      this.audio.pause();
    }
  }

  dispose(): void {
    this.stop();
    this.audio = null;
  }
}
