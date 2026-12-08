import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Router } from 'express';
import {
  inferDefaultClips,
  resolveEffectiveClips,
  type EntityBehaviorType,
  type QuantizeOptions,
  type RectBox,
  type SpriteAssetRecord,
  type SpriteCategory,
} from '@shared/types/sprites';
import { studioDb } from '../db/schema';
import { getAiClient } from '../ai/client';
import { PUBLIC_GAME_DATA_DIR, getActivePaths, safeSegment } from '../paths';
import { generateSpriteRawImage, type SpriteAiModel } from '../ai/spriteAi';
import {
  appendVariantFrameToSprite,
  quantizeSpriteSheet,
  writeEditedSpritePixels,
} from '../pipeline/pixelQuantizer';

const router = Router();

const DEFAULT_QUANTIZE: Record<SpriteCategory, { w: number; h: number; frames: number; behavior: EntityBehaviorType }> = {
  hero: { w: 16, h: 24, frames: 3, behavior: 'hero' },
  enemy: { w: 16, h: 16, frames: 2, behavior: 'enemy_wander' },
  npc: { w: 16, h: 16, frames: 1, behavior: 'npc' },
  prop: { w: 16, h: 16, frames: 1, behavior: 'prop_pot' },
  item: { w: 16, h: 16, frames: 1, behavior: 'pickup' },
  tileset: { w: 16, h: 16, frames: 1, behavior: 'none' },
  boss: { w: 32, h: 32, frames: 1, behavior: 'boss_golem' },
};

router.get('/', (_req, res) => {
  res.json(studioDb.listSprites());
});

router.post('/generate', async (req, res) => {
  try {
    const {
      id,
      name,
      category = 'enemy',
      prompt,
      model = 'gemini-nano-banana-2.1',
      targetWidth,
      targetHeight,
      frameCount,
      alphaThreshold = 128,
      snapToPalette = false,
      stripMagenta = true,
      trimBounds = true,
      entityBehavior,
      referenceSpriteId,
    } = req.body as {
      id?: string;
      name?: string;
      category?: SpriteCategory;
      prompt?: string;
      model?: SpriteAiModel;
      targetWidth?: number;
      targetHeight?: number;
      frameCount?: number;
      alphaThreshold?: number;
      snapToPalette?: boolean;
      stripMagenta?: boolean;
      trimBounds?: boolean;
      entityBehavior?: EntityBehaviorType;
      referenceSpriteId?: string | null;
    };

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const bible = studioDb.getWorldBible();
    if (!bible) return res.status(500).json({ error: 'World Bible not initialized' });

    const defaults = DEFAULT_QUANTIZE[category] || DEFAULT_QUANTIZE.prop;
    const finalW = Number(targetWidth) || defaults.w;
    const finalH = Number(targetHeight) || defaults.h;
    const finalFrames = Number(frameCount) || defaults.frames;

    const cleanId = safeSegment(
      id || name || prompt.slice(0, 24),
      `sprite_${Date.now()}`,
    );

    const existing = referenceSpriteId ? studioDb.getSprite(referenceSpriteId) : studioDb.getSprite(cleanId);

    const aiRes = await generateSpriteRawImage({
      id: cleanId,
      category,
      prompt: prompt.trim(),
      model,
      frameCount: finalFrames,
      targetWidth: finalW,
      targetHeight: finalH,
      worldBible: bible,
      referenceRawPath: existing?.rawCachePath || null,
      previousInteractionId: existing?.previousInteractionId || null,
    });

    const quantize: QuantizeOptions = {
      targetWidth: finalW,
      targetHeight: finalH,
      frameCount: finalFrames,
      alphaThreshold,
      snapToPalette,
      stripMagenta,
      trimBounds,
    };

    const qRes = await quantizeSpriteSheet({
      id: cleanId,
      category,
      rawBuffer: aiRes.rawBuffer,
      options: quantize,
      palette: bible.palette,
    });

    const footBox: RectBox = existing?.footBox || {
      x: Math.max(1, Math.round(finalW * 0.15)),
      y: Math.max(2, Math.round(finalH * 0.5)),
      w: Math.max(6, Math.round(finalW * 0.7)),
      h: Math.max(5, Math.round(finalH * 0.45)),
    };
    const hurtBox: RectBox = existing?.hurtBox || {
      x: 2,
      y: 2,
      w: Math.max(6, finalW - 4),
      h: Math.max(6, finalH - 4),
    };
    const hitBox: RectBox | null =
      existing?.hitBox !== undefined
        ? existing.hitBox
        : category === 'enemy' || category === 'boss' || category === 'hero'
          ? { x: 1, y: Math.round(finalH * 0.25), w: Math.max(6, finalW - 2), h: Math.max(6, Math.round(finalH * 0.65)) }
          : null;

    const behavior = entityBehavior || existing?.entityBehavior || defaults.behavior;
    const inferred = inferDefaultClips({
      category,
      entityBehavior: behavior,
      frameCount: finalFrames,
      frameWidth: finalW,
      frameHeight: finalH,
    });

    const spriteRecord: SpriteAssetRecord = {
      id: cleanId,
      name: name?.trim() || existing?.name || cleanId.replace(/_/g, ' '),
      category,
      prompt: prompt.trim(),
      model: aiRes.modelUsed,
      rawCachePath: aiRes.rawCachePath,
      previewPath: qRes.previewPath,
      exportedPath: existing?.exportedPath || null,
      frameWidth: finalW,
      frameHeight: finalH,
      frameCount: finalFrames,
      frames: qRes.frames,
      footBox,
      hurtBox,
      hitBox,
      quantize,
      entityBehavior: behavior,
      hp: existing?.hp ?? (category === 'boss' ? 10 : category === 'enemy' ? 2 : 1),
      damage: existing?.damage ?? (category === 'boss' ? 2 : category === 'enemy' ? 1 : 0),
      dropTable: existing?.dropTable ?? ['rupee', 'heart'],
      clips: existing?.clips || inferred.clips,
      handAnchors: existing?.handAnchors || inferred.handAnchors,
      previousInteractionId: aiRes.interactionId,
      state: 'draft',
      updatedAt: new Date().toISOString(),
    };

    const saved = studioDb.saveSprite(spriteRecord);
    res.json({
      sprite: saved,
      aiMode: aiRes.aiMode,
      usedRembgService: qRes.usedRembgService,
      note: aiRes.note,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post('/:id/quantize', async (req, res) => {
  try {
    const sprite = studioDb.getSprite(req.params.id);
    if (!sprite) return res.status(404).json({ error: 'Sprite not found' });

    const bible = studioDb.getWorldBible();
    if (!bible) return res.status(500).json({ error: 'World Bible not initialized' });

    const rawFile = sprite.rawCachePath
      ? path.join(getActivePaths().rawCacheDir, path.basename(sprite.rawCachePath))
      : null;

    if (!rawFile || !fs.existsSync(rawFile)) {
      return res.status(400).json({ error: 'Raw cache PNG missing for this sprite; generate it first.' });
    }

    const rawBuffer = fs.readFileSync(rawFile);
    const nextQuantize: QuantizeOptions = {
      ...sprite.quantize,
      ...req.body,
    };

    const qRes = await quantizeSpriteSheet({
      id: sprite.id,
      category: sprite.category,
      rawBuffer,
      options: nextQuantize,
      palette: bible.palette,
    });

    const inferred = inferDefaultClips({
      category: sprite.category,
      entityBehavior: sprite.entityBehavior,
      frameCount: nextQuantize.frameCount,
      frameWidth: nextQuantize.targetWidth,
      frameHeight: nextQuantize.targetHeight,
    });

    const updated = studioDb.saveSprite({
      ...sprite,
      frameWidth: nextQuantize.targetWidth,
      frameHeight: nextQuantize.targetHeight,
      frameCount: nextQuantize.frameCount,
      frames: qRes.frames,
      quantize: nextQuantize,
      clips: sprite.clips || inferred.clips,
      handAnchors: sprite.handAnchors || inferred.handAnchors,
      previewPath: `${qRes.previewPath}?v=${Date.now()}`,
      updatedAt: new Date().toISOString(),
    });

    res.json({ sprite: updated, usedRembgService: qRes.usedRembgService });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.put('/:id/pixels', async (req, res) => {
  try {
    const sprite = studioDb.getSprite(req.params.id);
    if (!sprite) return res.status(404).json({ error: 'Sprite not found' });

    const { pngBase64 } = req.body as { pngBase64?: string };
    if (!pngBase64) {
      return res.status(400).json({ error: 'pngBase64 is required' });
    }

    const expectedWidth = sprite.frameWidth * Math.max(1, sprite.frameCount);
    const expectedHeight = sprite.frameHeight;
    const written = await writeEditedSpritePixels({
      id: sprite.id,
      category: sprite.category,
      pngBase64,
      expectedWidth,
      expectedHeight,
    });

    // Keep exported game-data sprite synced if already exported
    if (sprite.exportedPath) {
      const cleanRel = sprite.exportedPath.split('?')[0].replace(/^\/game-data\//, '');
      const projectTarget = path.join(getActivePaths().projectGameDataDir, cleanRel);
      const publicTarget = path.join(PUBLIC_GAME_DATA_DIR, cleanRel);
      if (fs.existsSync(path.dirname(projectTarget))) {
        fs.copyFileSync(written.absolutePath, projectTarget);
      }
      if (fs.existsSync(path.dirname(publicTarget))) {
        fs.copyFileSync(written.absolutePath, publicTarget);
      }
    }

    const updated = studioDb.saveSprite({
      ...sprite,
      previewPath: written.previewPath,
      updatedAt: new Date().toISOString(),
    });

    res.json({ sprite: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/:id/append-variant', async (req, res) => {
  try {
    const sprite = studioDb.getSprite(req.params.id);
    if (!sprite) return res.status(404).json({ error: 'Sprite not found' });

    const bible = studioDb.getWorldBible();
    if (!bible) return res.status(500).json({ error: 'World Bible not initialized' });

    const defaultKind: 'open' | 'broken' | 'walk' | 'attack' =
      sprite.entityBehavior === 'prop_chest'
        ? 'open'
        : sprite.entityBehavior === 'prop_pot' || sprite.entityBehavior === 'prop_bush'
          ? 'broken'
          : sprite.category === 'hero' || sprite.category === 'enemy' || sprite.category === 'boss'
            ? 'attack'
            : 'walk';

    const { variantKind = defaultKind, prompt } = (req.body || {}) as {
      variantKind?: 'open' | 'broken' | 'walk' | 'attack' | 'custom';
      prompt?: string;
    };

    const actionPrompt =
      prompt?.trim() ||
      (variantKind === 'open'
        ? `Show this exact ${sprite.name} with its lid open revealing treasure inside`
        : variantKind === 'broken'
          ? `Show this exact ${sprite.name} shattered into broken shards on the ground`
          : variantKind === 'attack'
            ? `Show this exact ${sprite.name} in a dynamic forward attack pose`
            : `Show this exact ${sprite.name} taking a companion stepping walk frame`);

    let aiRawFrameBuffer: Buffer | null = null;
    let aiMode: 'gemini' | 'procedural_fallback' = 'procedural_fallback';
    let note: string | undefined =
      'GEMINI_API_KEY not set — synthesized companion pixel frame from frame #1 and stitched cleanly.';

    const ai = getAiClient();
    if (ai) {
      try {
        const cleanPrev = sprite.previewPath.split('?')[0];
        const previewFile = cleanPrev.startsWith('/draft-previews/')
          ? path.join(getActivePaths().draftPreviewsDir, cleanPrev.replace('/draft-previews/', ''))
          : null;
        if (previewFile && fs.existsSync(previewFile)) {
          const frame0Buf = await sharp(previewFile)
            .extract({ left: 0, top: 0, width: sprite.frameWidth, height: sprite.frameHeight })
            .png()
            .toBuffer();

          const fullPrompt = `${bible.artStylePrefix} Matching the exact proportions and palette of the reference sprite, generate ONE single ${sprite.frameWidth}x${sprite.frameHeight} pose frame: ${actionPrompt}. Solid flat #FF00FF magenta background.`;
          const interaction = await ai.interactions.create({
            model: 'gemini-nano-banana-2.1',
            input: [
              { type: 'text', text: fullPrompt },
              { type: 'image', mime_type: 'image/png', data: frame0Buf.toString('base64') },
            ],
            ...(sprite.previousInteractionId
              ? { previous_interaction_id: sprite.previousInteractionId }
              : {}),
          });
          if (interaction.output_image?.data) {
            aiRawFrameBuffer = Buffer.from(interaction.output_image.data, 'base64');
            aiMode = 'gemini';
            note = undefined;
          }
        }
      } catch (err) {
        note = `Gemini fallback used (${(err as Error).message}); stitched procedural companion frame cleanly.`;
      }
    }

    const stitched = await appendVariantFrameToSprite({
      sprite,
      variantKind,
      label: variantKind,
      palette: bible.palette,
      aiRawFrameBuffer,
    });

    const nextBase: SpriteAssetRecord = {
      ...sprite,
      frameCount: stitched.frameCount,
      frames: stitched.frames,
      quantize: { ...sprite.quantize, frameCount: stitched.frameCount },
      rawCachePath: stitched.rawCachePath,
      previewPath: stitched.previewPath,
    };

    const nextClips = resolveEffectiveClips(nextBase);
    const idx = stitched.newFrameIndex;

    if (variantKind === 'open') {
      nextClips.open = { name: 'open', frameIndices: [idx], fps: 2, loop: false };
    } else if (variantKind === 'broken') {
      nextClips.broken = { name: 'broken', frameIndices: [idx], fps: 8, loop: false };
    } else if (variantKind === 'walk') {
      nextClips.walk = {
        name: 'walk',
        frameIndices: [0, idx],
        fps: 6,
        loop: true,
        ...(sprite.category === 'hero'
          ? {
              directional: {
                ...(nextClips.walk?.directional || {}),
                south: [0, idx],
              },
            }
          : {}),
      };
    } else {
      nextClips.attack = {
        name: 'attack',
        frameIndices: [idx],
        fps: 10,
        loop: false,
        ...(sprite.category === 'hero'
          ? {
              directional: {
                ...(nextClips.attack?.directional || {}),
                south: [idx],
              },
            }
          : {}),
      };
    }

    const saved = studioDb.saveSprite({
      ...nextBase,
      clips: nextClips,
      updatedAt: new Date().toISOString(),
    });

    res.json({ sprite: saved, aiMode, note });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.put('/:id', (req, res) => {
  const existing = studioDb.getSprite(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Sprite not found' });

  const merged: SpriteAssetRecord = {
    ...existing,
    ...req.body,
    id: existing.id,
    updatedAt: new Date().toISOString(),
  };
  res.json(studioDb.saveSprite(merged));
});

router.delete('/:id', (req, res) => {
  studioDb.deleteSprite(req.params.id);
  res.json({ ok: true });
});

export default router;
