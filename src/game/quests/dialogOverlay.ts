import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@shared/types/maps';

export class DialogOverlay {
  private queue: string[] = [];
  private charIndex = 0;
  private tick = 0;

  get isOpen(): boolean {
    return this.queue.length > 0;
  }

  open(lines: string[]): void {
    const clean = lines.map(l => l.trim()).filter(Boolean);
    if (clean.length === 0) return;
    this.queue = clean;
    this.charIndex = 0;
    this.tick = 0;
  }

  update(): void {
    if (!this.isOpen) return;
    this.tick++;
    const current = this.queue[0];
    if (this.charIndex < current.length && this.tick % 2 === 0) {
      this.charIndex += 2;
    }
  }

  advance(): void {
    if (!this.isOpen) return;
    const current = this.queue[0];
    if (this.charIndex < current.length) {
      this.charIndex = current.length;
      return;
    }
    this.queue.shift();
    this.charIndex = 0;
    this.tick = 0;
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (!this.isOpen) return;
    const line = this.queue[0].slice(0, this.charIndex);

    const boxX = 16;
    const boxY = CANVAS_HEIGHT - 64;
    const boxW = CANVAS_WIDTH - 32;
    const boxH = 52;

    ctx.save();
    ctx.fillStyle = 'rgba(13, 18, 30, 0.94)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = '#e5c158';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '8px monospace';
    ctx.textBaseline = 'top';

    // Word wrap onto up to 3 lines
    const words = line.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (test.length > 42) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    for (let i = 0; i < Math.min(3, lines.length); i++) {
      ctx.fillText(lines[i], boxX + 10, boxY + 9 + i * 12);
    }

    if (this.charIndex >= this.queue[0].length && Math.floor(this.tick / 16) % 2 === 0) {
      ctx.fillStyle = '#facc15';
      ctx.fillText('▼', boxX + boxW - 18, boxY + boxH - 14);
    }
    ctx.restore();
  }
}
