export interface InputSnapshot {
  dx: number;
  dy: number;
  swordJustPressed: boolean;
  subJustPressed: boolean;
  interactJustPressed: boolean;
}

export class GameInput {
  private downKeys = new Set<string>();
  private prevSword = false;
  private prevSub = false;
  private prevInteract = false;

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
      document.activeElement?.tagName !== 'INPUT' &&
      document.activeElement?.tagName !== 'TEXTAREA'
    ) {
      e.preventDefault();
    }
    this.downKeys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.downKeys.delete(e.code);
  };

  attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.downKeys.clear();
  }

  poll(): InputSnapshot {
    let dx = 0;
    let dy = 0;
    if (this.downKeys.has('ArrowLeft') || this.downKeys.has('KeyA')) dx -= 1;
    if (this.downKeys.has('ArrowRight') || this.downKeys.has('KeyD')) dx += 1;
    if (this.downKeys.has('ArrowUp') || this.downKeys.has('KeyW')) dy -= 1;
    if (this.downKeys.has('ArrowDown') || this.downKeys.has('KeyS')) dy += 1;

    let sword = this.downKeys.has('Space') || this.downKeys.has('KeyJ');
    let sub = this.downKeys.has('KeyK') || this.downKeys.has('KeyX');
    let interact = this.downKeys.has('KeyE') || this.downKeys.has('Enter');

    // Optional Gamepad support
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads?.[0];
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.abs(ax) > 0.3) dx = Math.sign(ax);
      if (Math.abs(ay) > 0.3) dy = Math.sign(ay);
      if (pad.buttons[14]?.pressed) dx = -1;
      if (pad.buttons[15]?.pressed) dx = 1;
      if (pad.buttons[12]?.pressed) dy = -1;
      if (pad.buttons[13]?.pressed) dy = 1;
      if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed) sword = true;
      if (pad.buttons[1]?.pressed) sub = true;
      if (pad.buttons[3]?.pressed) interact = true;
    }

    const snap: InputSnapshot = {
      dx,
      dy,
      swordJustPressed: sword && !this.prevSword,
      subJustPressed: sub && !this.prevSub,
      interactJustPressed: interact && !this.prevInteract,
    };

    this.prevSword = sword;
    this.prevSub = sub;
    this.prevInteract = interact;
    return snap;
  }
}
