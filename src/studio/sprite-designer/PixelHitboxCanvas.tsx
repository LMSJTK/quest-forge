import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Eye,
  Pencil,
  Eraser,
  Pipette,
  PaintBucket,
  FlipHorizontal2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Save,
  Crosshair,
  Sliders,
} from 'lucide-react';
import {
  resolveEffectiveClips,
  type AnimationClip,
  type AnimationClipName,
  type RectBox,
  type SpriteAssetRecord,
  type SpriteDirection,
  type SpriteHandAnchors,
} from '@shared/types/sprites';

interface Props {
  sprite: SpriteAssetRecord | null;
  palette: string[];
  pendingSheetDataUrl: string | null;
  savingPixels?: boolean;
  onUpdateBoxes: (boxes: {
    footBox: RectBox;
    hurtBox: RectBox;
    hitBox: RectBox | null;
  }) => void;
  onUpdatePixels: (fullSheetDataUrl: string) => void;
  onSavePixels: () => Promise<void>;
  onUpdateClipsAndAnchors: (patch: {
    clips?: Record<string, AnimationClip>;
    handAnchors?: SpriteHandAnchors;
  }) => void;
}

type CanvasMode = 'hitbox' | 'paint' | 'anchor';
type PaintTool = 'pencil' | 'eraser' | 'eyedropper' | 'fill';
type ActiveBoxKey = 'footBox' | 'hurtBox' | 'hitBox';

const CLIP_ORDER: AnimationClipName[] = ['idle', 'walk', 'attack', 'hurt', 'open', 'broken'];

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function PixelHitboxCanvas({
  sprite,
  palette,
  pendingSheetDataUrl,
  savingPixels = false,
  onUpdateBoxes,
  onUpdatePixels,
  onSavePixels,
  onUpdateClipsAndAnchors,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const workingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintingRef = useRef(false);
  const strokeDirtyRef = useRef(false);
  const lastPaintedRef = useRef<string | null>(null);

  const [mode, setMode] = useState<CanvasMode>('hitbox');
  const [paintTool, setPaintTool] = useState<PaintTool>('pencil');
  const [mirrorX, setMirrorX] = useState(false);
  const [activeColor, setActiveColor] = useState(palette[0] || '#22c55e');
  const [anchorDir, setAnchorDir] = useState<SpriteDirection>('south');
  const [previewClip, setPreviewClip] = useState<'all' | AnimationClipName>('all');

  const [imageRev, setImageRev] = useState(0);
  const [strokeRev, setStrokeRev] = useState(0);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [activeBoxKey, setActiveBoxKey] = useState<ActiveBoxKey>('footBox');
  const [zoom, setZoom] = useState(12);
  const [animatePreview, setAnimatePreview] = useState(true);
  const [testWalkBob, setTestWalkBob] = useState(true);
  const [testHitFlash, setTestHitFlash] = useState(false);

  const activeSourceUrl = pendingSheetDataUrl || sprite?.previewPath || null;

  useEffect(() => {
    setActiveFrameIdx(idx => {
      if (!sprite) return 0;
      return Math.min(idx, Math.max(0, sprite.frameCount - 1));
    });
  }, [sprite?.id, sprite?.frameCount]);

  useEffect(() => {
    if (!sprite || !activeSourceUrl) {
      workingCanvasRef.current = null;
      setImageRev(v => v + 1);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const sheetW = sprite.frameWidth * Math.max(1, sprite.frameCount);
      const sheetH = sprite.frameHeight;
      const off = workingCanvasRef.current || document.createElement('canvas');
      off.width = sheetW;
      off.height = sheetH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = false;
        octx.clearRect(0, 0, sheetW, sheetH);
        octx.drawImage(img, 0, 0, sheetW, sheetH);
      }
      workingCanvasRef.current = off;
      setImageRev(v => v + 1);
    };
    img.src = activeSourceUrl;
    return () => {
      cancelled = true;
    };
  }, [sprite?.id, sprite?.frameWidth, sprite?.frameHeight, sprite?.frameCount, activeSourceUrl]);

  const effectiveClips = useMemo(
    () => (sprite ? resolveEffectiveClips(sprite) : {}),
    [sprite],
  );

  // Draw zoomed main editor canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sprite) return;
    const fw = sprite.frameWidth;
    const fh = sprite.frameHeight;
    canvas.width = fw * zoom;
    canvas.height = fh * zoom;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Checkerboard
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#181e29' : '#202836';
        ctx.fillRect(x * zoom, y * zoom, zoom, zoom);
      }
    }

    const slice = sprite.frames[activeFrameIdx] || {
      x: activeFrameIdx * fw,
      y: 0,
      w: fw,
      h: fh,
    };

    const sheet = workingCanvasRef.current;
    if (sheet && sheet.width > 0) {
      ctx.drawImage(sheet, slice.x, slice.y, slice.w, slice.h, 0, 0, fw * zoom, fh * zoom);
    }

    // Subtle pixel grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= fw; x++) {
      ctx.beginPath();
      ctx.moveTo(x * zoom, 0);
      ctx.lineTo(x * zoom, fh * zoom);
      ctx.stroke();
    }
    for (let y = 0; y <= fh; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * zoom);
      ctx.lineTo(fw * zoom, y * zoom);
      ctx.stroke();
    }

    if (mode === 'hitbox') {
      const drawBox = (box: RectBox | null, color: string, label: string, selected: boolean) => {
        if (!box) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = selected ? 2.5 : 1.5;
        ctx.fillStyle = `${color}28`;
        ctx.fillRect(box.x * zoom, box.y * zoom, box.w * zoom, box.h * zoom);
        ctx.strokeRect(box.x * zoom, box.y * zoom, box.w * zoom, box.h * zoom);
        ctx.fillStyle = color;
        ctx.font = 'bold 10px monospace';
        ctx.fillText(label, box.x * zoom + 2, Math.max(10, box.y * zoom - 3));
        ctx.restore();
      };

      drawBox(sprite.hurtBox, '#eab308', 'HURT', activeBoxKey === 'hurtBox');
      drawBox(sprite.footBox, '#22c55e', 'FOOT', activeBoxKey === 'footBox');
      drawBox(sprite.hitBox, '#ef4444', 'HIT', activeBoxKey === 'hitBox');
    } else if (mode === 'anchor') {
      const anchor = sprite.handAnchors?.[anchorDir] || {
        x: Math.floor(fw / 2),
        y: Math.floor(fh * 0.65),
      };
      const ax = (anchor.x + 0.5) * zoom;
      const ay = (anchor.y + 0.5) * zoom;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax - zoom, ay);
      ctx.lineTo(ax + zoom, ay);
      ctx.moveTo(ax, ay - zoom);
      ctx.lineTo(ax, ay + zoom);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(anchor.x * zoom + 2, anchor.y * zoom + 2, Math.max(3, zoom - 4), Math.max(3, zoom - 4));
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`HAND (${anchorDir})`, Math.min(canvas.width - 75, ax + 6), Math.max(11, ay - 6));
      ctx.restore();
    }
  }, [sprite, activeFrameIdx, zoom, activeBoxKey, mode, anchorDir, imageRev, strokeRev]);

  // Live animated preview canvas driven by working canvas & selected named clip
  useEffect(() => {
    let raf = 0;
    let tick = 0;
    const renderPreview = () => {
      tick++;
      const pCanvas = previewCanvasRef.current;
      const sheet = workingCanvasRef.current;
      if (pCanvas && sprite && sheet && sheet.width > 0) {
        const ctx = pCanvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = '#389b4d';
          ctx.fillRect(0, 0, pCanvas.width, pCanvas.height);

          const scale = sprite.frameWidth >= 32 ? 2 : 3;
          let idx = activeFrameIdx;

          if (animatePreview) {
            if (previewClip !== 'all' && effectiveClips[previewClip]) {
              const clip = effectiveClips[previewClip];
              const list = clip.frameIndices;
              const ticksPerFrame = Math.max(3, Math.round(60 / Math.max(1, clip.fps)));
              const slot = Math.floor(tick / ticksPerFrame) % Math.max(1, list.length);
              idx = list[slot] ?? 0;
            } else {
              idx = Math.floor(tick / 18) % Math.max(1, sprite.frameCount);
            }
          }

          const slice = sprite.frames[idx] || {
            x: idx * sprite.frameWidth,
            y: 0,
            w: sprite.frameWidth,
            h: sprite.frameHeight,
          };

          const bob = testWalkBob && animatePreview && Math.floor(tick / 9) % 2 === 1 ? -1 : 0;
          const dx = Math.round((pCanvas.width - slice.w * scale) / 2);
          const dy = Math.round((pCanvas.height - slice.h * scale) / 2) + bob * scale;

          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.ellipse(pCanvas.width / 2, dy + slice.h * scale - 2, (slice.w * scale) / 3, 5, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.drawImage(
            sheet,
            slice.x,
            slice.y,
            slice.w,
            slice.h,
            dx,
            dy,
            slice.w * scale,
            slice.h * scale,
          );

          if (testHitFlash && Math.floor(tick / 6) % 2 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.fillRect(dx, dy, slice.w * scale, slice.h * scale);
          }
        }
      }
      raf = requestAnimationFrame(renderPreview);
    };
    raf = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(raf);
  }, [sprite, animatePreview, activeFrameIdx, testWalkBob, testHitFlash, previewClip, effectiveClips, imageRev, strokeRev]);

  const coordsFromPointer = useCallback(
    (clientX: number, clientY: number): { lx: number; ly: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas || !sprite) return null;
      const rect = canvas.getBoundingClientRect();
      const lx = Math.max(
        0,
        Math.min(sprite.frameWidth - 1, Math.floor(((clientX - rect.left) / rect.width) * sprite.frameWidth)),
      );
      const ly = Math.max(
        0,
        Math.min(sprite.frameHeight - 1, Math.floor(((clientY - rect.top) / rect.height) * sprite.frameHeight)),
      );
      return { lx, ly };
    },
    [sprite],
  );

  const commitWorkingSheet = useCallback(() => {
    const sheet = workingCanvasRef.current;
    if (!sheet) return;
    onUpdatePixels(sheet.toDataURL('image/png'));
  }, [onUpdatePixels]);

  const paintAt = useCallback(
    (lx: number, ly: number) => {
      if (!sprite || !workingCanvasRef.current) return;
      const octx = workingCanvasRef.current.getContext('2d');
      if (!octx) return;

      const fw = sprite.frameWidth;
      const sliceX = activeFrameIdx * fw;

      const applySingle = (px: number, py: number) => {
        if (paintTool === 'eraser') {
          octx.clearRect(sliceX + px, py, 1, 1);
        } else {
          octx.fillStyle = activeColor;
          octx.fillRect(sliceX + px, py, 1, 1);
        }
      };

      applySingle(lx, ly);
      if (mirrorX) {
        const mx = fw - 1 - lx;
        if (mx !== lx) applySingle(mx, ly);
      }
      strokeDirtyRef.current = true;
      setStrokeRev(v => v + 1);
    },
    [sprite, activeFrameIdx, paintTool, activeColor, mirrorX],
  );

  const floodFillFrame = useCallback(
    (startX: number, startY: number) => {
      if (!sprite || !workingCanvasRef.current) return;
      const octx = workingCanvasRef.current.getContext('2d');
      if (!octx) return;

      const fw = sprite.frameWidth;
      const fh = sprite.frameHeight;
      const sliceX = activeFrameIdx * fw;
      const imgData = octx.getImageData(sliceX, 0, fw, fh);
      const d = imgData.data;

      const idx0 = (startY * fw + startX) * 4;
      const tr = d[idx0];
      const tg = d[idx0 + 1];
      const tb = d[idx0 + 2];
      const ta = d[idx0 + 3];
      const [nr, ng, nb, na] = hexToRgba(activeColor);

      if (tr === nr && tg === ng && tb === nb && ta === na) return;

      const stack: Array<[number, number]> = [[startX, startY]];
      const visited = new Set<number>();

      while (stack.length > 0) {
        const [x, y] = stack.pop()!;
        if (x < 0 || y < 0 || x >= fw || y >= fh) continue;
        const p = y * fw + x;
        if (visited.has(p)) continue;
        visited.add(p);

        const i = p * 4;
        if (d[i] !== tr || d[i + 1] !== tg || d[i + 2] !== tb || d[i + 3] !== ta) {
          continue;
        }
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
        d[i + 3] = na;
        stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }

      octx.putImageData(imgData, sliceX, 0);
      setStrokeRev(v => v + 1);
      commitWorkingSheet();
    },
    [sprite, activeFrameIdx, activeColor, commitWorkingSheet],
  );

  const nudgeActiveFrame = (dx: number, dy: number) => {
    if (!sprite || !workingCanvasRef.current) return;
    const octx = workingCanvasRef.current.getContext('2d');
    if (!octx) return;

    const fw = sprite.frameWidth;
    const fh = sprite.frameHeight;
    const sliceX = activeFrameIdx * fw;
    const src = octx.getImageData(sliceX, 0, fw, fh);
    const dst = octx.createImageData(fw, fh);

    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= fw || ny >= fh) continue;
        const si = (y * fw + x) * 4;
        const di = (ny * fw + nx) * 4;
        dst.data[di] = src.data[si];
        dst.data[di + 1] = src.data[si + 1];
        dst.data[di + 2] = src.data[si + 2];
        dst.data[di + 3] = src.data[si + 3];
      }
    }

    octx.putImageData(dst, sliceX, 0);
    setStrokeRev(v => v + 1);
    commitWorkingSheet();
  };

  if (!sprite) {
    return (
      <div className="canvas-well" style={{ minHeight: 340 }}>
        <span style={{ color: 'var(--text-muted)' }}>
          Select or generate a sprite to inspect pixel grid, touch up pixels, &amp; calibrate hitboxes.
        </span>
      </div>
    );
  }

  const currentBox: RectBox | null =
    activeBoxKey === 'footBox'
      ? sprite.footBox
      : activeBoxKey === 'hurtBox'
        ? sprite.hurtBox
        : sprite.hitBox;

  const updateCurrentBox = (patch: Partial<RectBox>) => {
    const base = currentBox || { x: 2, y: 2, w: 10, h: 10 };
    const nextBox: RectBox = {
      x: Math.max(0, Math.min(sprite.frameWidth - 1, patch.x ?? base.x)),
      y: Math.max(0, Math.min(sprite.frameHeight - 1, patch.y ?? base.y)),
      w: Math.max(2, Math.min(sprite.frameWidth, patch.w ?? base.w)),
      h: Math.max(2, Math.min(sprite.frameHeight, patch.h ?? base.h)),
    };
    onUpdateBoxes({
      footBox: activeBoxKey === 'footBox' ? nextBox : sprite.footBox,
      hurtBox: activeBoxKey === 'hurtBox' ? nextBox : sprite.hurtBox,
      hitBox: activeBoxKey === 'hitBox' ? nextBox : sprite.hitBox,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = coordsFromPointer(e.clientX, e.clientY);
    if (!coords) return;
    const { lx, ly } = coords;

    if (mode === 'hitbox') {
      const bw = currentBox?.w ?? 8;
      const bh = currentBox?.h ?? 8;
      updateCurrentBox({
        x: Math.max(0, Math.min(sprite.frameWidth - bw, Math.round(lx - bw / 2))),
        y: Math.max(0, Math.min(sprite.frameHeight - bh, Math.round(ly - bh / 2))),
      });
      return;
    }

    if (mode === 'anchor') {
      const nextAnchors: SpriteHandAnchors = {
        ...(sprite.handAnchors || {}),
        [anchorDir]: { x: lx, y: ly },
      };
      onUpdateClipsAndAnchors({ handAnchors: nextAnchors });
      return;
    }

    // Paint mode
    if (paintTool === 'eyedropper') {
      const octx = workingCanvasRef.current?.getContext('2d');
      if (octx) {
        const px = octx.getImageData(activeFrameIdx * sprite.frameWidth + lx, ly, 1, 1).data;
        if (px[3] > 0) {
          setActiveColor(rgbToHex(px[0], px[1], px[2]));
          setPaintTool('pencil');
        }
      }
      return;
    }

    if (paintTool === 'fill') {
      floodFillFrame(lx, ly);
      return;
    }

    paintingRef.current = true;
    lastPaintedRef.current = `${lx},${ly}`;
    paintAt(lx, ly);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'paint' || !paintingRef.current) return;
    const coords = coordsFromPointer(e.clientX, e.clientY);
    if (!coords) return;
    const sig = `${coords.lx},${coords.ly}`;
    if (sig === lastPaintedRef.current) return;
    lastPaintedRef.current = sig;
    paintAt(coords.lx, coords.ly);
  };

  const finishStroke = () => {
    if (!paintingRef.current) return;
    paintingRef.current = false;
    lastPaintedRef.current = null;
    if (strokeDirtyRef.current) {
      strokeDirtyRef.current = false;
      commitWorkingSheet();
    }
  };

  const activeClipObj =
    previewClip !== 'all' ? effectiveClips[previewClip] || null : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Top Mode & Tool Bar */}
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="pill-grid">
          <button
            type="button"
            id="btn-canvas-mode-hitbox"
            className={`pill ${mode === 'hitbox' ? 'active' : ''}`}
            onClick={() => setMode('hitbox')}
          >
            <Sliders size={11} /> Hitboxes
          </button>
          <button
            type="button"
            id="btn-canvas-mode-paint"
            className={`pill ${mode === 'paint' ? 'active' : ''}`}
            onClick={() => setMode('paint')}
          >
            <Pencil size={11} /> Pixel Touch-Up
          </button>
          <button
            type="button"
            id="btn-canvas-mode-anchor"
            className={`pill ${mode === 'anchor' ? 'active' : ''}`}
            onClick={() => setMode('anchor')}
          >
            <Crosshair size={11} /> Clips &amp; Hand Anchors
          </button>
        </div>

        <div className="row-gap">
          <span className="badge">
            {sprite.frameWidth}×{sprite.frameHeight} • {sprite.frameCount}f
          </span>
          <select
            id="hitbox-zoom-select"
            className="select"
            style={{ width: 84 }}
            value={zoom}
            onChange={e => setZoom(Number(e.target.value))}
          >
            <option value={8}>8× Zoom</option>
            <option value={12}>12× Zoom</option>
            <option value={16}>16× Zoom</option>
          </select>
        </div>
      </div>

      {/* Mode-specific secondary bar */}
      {mode === 'hitbox' && (
        <div className="pill-grid">
          <button
            type="button"
            id="btn-box-foot"
            className={`pill emerald ${activeBoxKey === 'footBox' ? 'active' : ''}`}
            onClick={() => setActiveBoxKey('footBox')}
          >
            Foot Collision
          </button>
          <button
            type="button"
            id="btn-box-hurt"
            className={`pill ${activeBoxKey === 'hurtBox' ? 'active' : ''}`}
            onClick={() => setActiveBoxKey('hurtBox')}
          >
            Hurtbox
          </button>
          <button
            type="button"
            id="btn-box-hit"
            className={`pill ${activeBoxKey === 'hitBox' ? 'active' : ''}`}
            onClick={() => setActiveBoxKey('hitBox')}
          >
            Weapon/Hazard Hitbox
          </button>
        </div>
      )}

      {mode === 'paint' && (
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <div className="pill-grid">
            <button
              type="button"
              id="btn-paint-pencil"
              className={`pill ${paintTool === 'pencil' ? 'active' : ''}`}
              onClick={() => setPaintTool('pencil')}
            >
              <Pencil size={11} /> Pencil
            </button>
            <button
              type="button"
              id="btn-paint-eraser"
              className={`pill ${paintTool === 'eraser' ? 'active' : ''}`}
              onClick={() => setPaintTool('eraser')}
            >
              <Eraser size={11} /> Eraser
            </button>
            <button
              type="button"
              id="btn-paint-eyedropper"
              className={`pill ${paintTool === 'eyedropper' ? 'active' : ''}`}
              onClick={() => setPaintTool('eyedropper')}
            >
              <Pipette size={11} /> Pick
            </button>
            <button
              type="button"
              id="btn-paint-fill"
              className={`pill ${paintTool === 'fill' ? 'active' : ''}`}
              onClick={() => setPaintTool('fill')}
            >
              <PaintBucket size={11} /> Fill
            </button>
            <button
              type="button"
              id="toggle-paint-mirror-x"
              className={`pill ${mirrorX ? 'active' : ''}`}
              onClick={() => setMirrorX(v => !v)}
              title="Symmetric horizontal mirror painting"
            >
              <FlipHorizontal2 size={11} /> Mirror-X
            </button>
          </div>

          <div className="row-gap">
            <div className="nudge-cross" title="Nudge active frame pixels by 1px">
              <button type="button" id="btn-nudge-left" className="btn btn-sm btn-icon" onClick={() => nudgeActiveFrame(-1, 0)}>
                <ArrowLeft size={12} />
              </button>
              <button type="button" id="btn-nudge-up" className="btn btn-sm btn-icon" onClick={() => nudgeActiveFrame(0, -1)}>
                <ArrowUp size={12} />
              </button>
              <button type="button" id="btn-nudge-down" className="btn btn-sm btn-icon" onClick={() => nudgeActiveFrame(0, 1)}>
                <ArrowDown size={12} />
              </button>
              <button type="button" id="btn-nudge-right" className="btn btn-sm btn-icon" onClick={() => nudgeActiveFrame(1, 0)}>
                <ArrowRight size={12} />
              </button>
            </div>
            <button
              type="button"
              id="btn-save-pixels"
              className="btn btn-sm btn-emerald"
              disabled={!pendingSheetDataUrl || savingPixels}
              onClick={() => void onSavePixels()}
            >
              <Save size={12} /> {savingPixels ? 'Saving...' : 'Save Pixels'}
            </button>
          </div>
        </div>
      )}

      {mode === 'anchor' && (
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <div className="pill-grid">
            {(['south', 'north', 'east', 'west'] as SpriteDirection[]).map(dir => (
              <button
                key={dir}
                type="button"
                id={`btn-anchor-dir-${dir}`}
                className={`pill ${anchorDir === dir ? 'active' : ''}`}
                onClick={() => setAnchorDir(dir)}
              >
                Hand: {dir.toUpperCase()}
              </button>
            ))}
          </div>
          <span className="text-muted-sm">
            Click pixel grid to set weapon hand origin ({sprite.handAnchors?.[anchorDir]?.x ?? 'auto'},
            {sprite.handAnchors?.[anchorDir]?.y ?? 'auto'})
          </span>
        </div>
      )}

      <div className="canvas-well">
        <canvas
          ref={canvasRef}
          id="pixel-hitbox-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerLeave={finishStroke}
          className="pixel-canvas"
          style={{ cursor: 'crosshair', touchAction: 'none' }}
          title={
            mode === 'paint'
              ? 'Click or drag to touch up 1px pixels'
              : mode === 'anchor'
                ? 'Click to reposition weapon hand anchor'
                : 'Click anywhere on the pixel grid to reposition the selected hitbox'
          }
        />
        <div className="legend-row">
          <span>
            <span className="swatch" style={{ background: '#22c55e' }} />
            Foot ({sprite.footBox.x},{sprite.footBox.y} {sprite.footBox.w}×{sprite.footBox.h})
          </span>
          <span>
            <span className="swatch" style={{ background: '#eab308' }} />
            Hurt ({sprite.hurtBox.x},{sprite.hurtBox.y} {sprite.hurtBox.w}×{sprite.hurtBox.h})
          </span>
          {sprite.hitBox && (
            <span>
              <span className="swatch" style={{ background: '#ef4444' }} />
              Hit ({sprite.hitBox.x},{sprite.hitBox.y} {sprite.hitBox.w}×{sprite.hitBox.h})
            </span>
          )}
        </div>
      </div>

      {/* Palette Tray in Paint Mode */}
      {mode === 'paint' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="row-between">
            <span className="field-label">World Bible 32-Color Tray</span>
            <label className="row-gap" style={{ fontSize: 11 }}>
              <span>Active: <code>{activeColor}</code></span>
              <input
                id="input-paint-custom-color"
                type="color"
                value={activeColor}
                onChange={e => {
                  setActiveColor(e.target.value);
                  if (paintTool === 'eraser') setPaintTool('pencil');
                }}
              />
            </label>
          </div>
          <div className="palette-grid" style={{ gridTemplateColumns: 'repeat(16, 1fr)' }}>
            {palette.slice(0, 32).map((hex, i) => (
              <button
                key={`${hex}-${i}`}
                type="button"
                id={`palette-swatch-${i}`}
                className={`palette-swatch-btn ${activeColor.toLowerCase() === hex.toLowerCase() && paintTool !== 'eraser' ? 'active' : ''}`}
                style={{ background: hex }}
                onClick={() => {
                  setActiveColor(hex);
                  if (paintTool === 'eraser') setPaintTool('pencil');
                }}
                title={hex}
              />
            ))}
          </div>
        </div>
      )}

      {/* Frame slice tabs + numeric fine-tuning / clip editor + live engine juice preview */}
      <div className="row-between" style={{ alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="field-label">Frame Slices</span>
          <div className="pill-grid">
            {sprite.frames.map(f => (
              <button
                key={f.index}
                type="button"
                id={`btn-frame-slice-${f.index}`}
                className={`pill ${activeFrameIdx === f.index ? 'active' : ''}`}
                onClick={() => setActiveFrameIdx(f.index)}
              >
                #{f.index + 1} {f.label}
              </button>
            ))}
          </div>

          {mode === 'anchor' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label className="field-group">
                <span className="field-label">Inspect / Preview Named Clip</span>
                <select
                  id="select-preview-clip"
                  className="select"
                  value={previewClip}
                  onChange={e => setPreviewClip(e.target.value as 'all' | AnimationClipName)}
                >
                  <option value="all">Cycle All Frames</option>
                  {CLIP_ORDER.map(name => (
                    <option key={name} value={name}>
                      {name} {effectiveClips[name] ? `(${effectiveClips[name].frameIndices.join(',')})` : '(unbound)'}
                    </option>
                  ))}
                </select>
              </label>

              {previewClip !== 'all' && (
                <div className="row-gap">
                  <label className="field-group" style={{ flex: 2 }}>
                    <span className="field-label">Frame Indices (0-based)</span>
                    <input
                      id="input-clip-frames"
                      className="input"
                      value={(activeClipObj?.frameIndices || [0]).join(', ')}
                      onChange={e => {
                        const parsed = e.target.value
                          .split(',')
                          .map(s => Number(s.trim()))
                          .filter(n => Number.isInteger(n) && n >= 0 && n < sprite.frameCount);
                        const nextClips: Record<string, AnimationClip> = {
                          ...effectiveClips,
                          [previewClip]: {
                            name: previewClip,
                            frameIndices: parsed.length > 0 ? parsed : [0],
                            fps: activeClipObj?.fps || 6,
                            loop: previewClip === 'idle' || previewClip === 'walk',
                          },
                        };
                        onUpdateClipsAndAnchors({ clips: nextClips });
                      }}
                    />
                  </label>
                  <label className="field-group" style={{ flex: 1 }}>
                    <span className="field-label">FPS</span>
                    <input
                      id="input-clip-fps"
                      type="number"
                      className="input"
                      min={1}
                      max={30}
                      value={activeClipObj?.fps || 6}
                      onChange={e => {
                        const fps = Math.max(1, Math.min(30, Number(e.target.value) || 6));
                        const nextClips: Record<string, AnimationClip> = {
                          ...effectiveClips,
                          [previewClip]: {
                            name: previewClip,
                            frameIndices: activeClipObj?.frameIndices || [0],
                            fps,
                            loop: activeClipObj?.loop ?? true,
                          },
                        };
                        onUpdateClipsAndAnchors({ clips: nextClips });
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          ) : currentBox ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {(['x', 'y', 'w', 'h'] as const).map(k => (
                <label key={k} className="field-group">
                  <span className="field-label">{k.toUpperCase()}</span>
                  <input
                    type="number"
                    className="input"
                    value={currentBox[k]}
                    onChange={e => updateCurrentBox({ [k]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => updateCurrentBox({ x: 2, y: 4, w: 12, h: 10 })}
            >
              + Enable Weapon/Hazard Hitbox
            </button>
          )}
        </div>

        <div className="panel" style={{ width: 170, flexShrink: 0 }}>
          <div className="panel-header" style={{ padding: '6px 10px' }}>
            <span className="panel-title">
              <Eye size={11} /> Live Juice
            </span>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => setAnimatePreview(v => !v)}
              title={animatePreview ? 'Pause animation' : 'Play animation'}
            >
              {animatePreview ? <Pause size={11} /> : <Play size={11} />}
            </button>
          </div>
          <div className="panel-body" style={{ padding: 8, alignItems: 'center', gap: 6 }}>
            <canvas
              ref={previewCanvasRef}
              id="sprite-live-juice-canvas"
              width={96}
              height={96}
              className="pixel-canvas"
            />
            <label style={{ fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={testWalkBob}
                onChange={e => setTestWalkBob(e.target.checked)}
              />
              Walk Bob
            </label>
            <label style={{ fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={testHitFlash}
                onChange={e => setTestHitFlash(e.target.checked)}
              />
              Hit Flash
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
