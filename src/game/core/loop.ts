export class FixedLoop {
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private readonly stepMs = 1000 / 60;
  private onTick: () => void;
  private onRender: () => void;

  constructor(onTick: () => void, onRender: () => void) {
    this.onTick = onTick;
    this.onRender = onRender;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(100, now - this.lastTime);
      this.lastTime = now;
      this.accumulator += dt;
      while (this.accumulator >= this.stepMs) {
        this.onTick();
        this.accumulator -= this.stepMs;
      }
      this.onRender();
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
