import fs from 'node:fs';
import path from 'node:path';
import type { SpriteCategory } from '@shared/types/sprites';
import type { WorldBible } from '@shared/types/worldBible';
import { getActivePaths, safeSegment } from '../paths';
import { getAiClient } from './client';
import { generateProceduralPromptSprite } from '../db/pixelArtGenerator';

export type SpriteAiModel = 'gemini-nano-banana-2.1' | 'gemini-3-pro-image';

export interface SpriteAiResult {
  rawBuffer: Buffer;
  rawCachePath: string;
  fullPrompt: string;
  modelUsed: string;
  interactionId: string | null;
  aiMode: 'gemini' | 'procedural_fallback';
  note?: string;
}

export async function generateSpriteRawImage(params: {
  id: string;
  category: SpriteCategory;
  prompt: string;
  model?: SpriteAiModel;
  frameCount: number;
  targetWidth: number;
  targetHeight: number;
  worldBible: WorldBible;
  referenceRawPath?: string | null;
  previousInteractionId?: string | null;
}): Promise<SpriteAiResult> {
  const {
    id,
    category,
    prompt,
    model = 'gemini-nano-banana-2.1',
    frameCount,
    targetWidth,
    targetHeight,
    worldBible,
    referenceRawPath,
    previousInteractionId,
  } = params;

  const layoutDirective =
    frameCount === 3
      ? 'Arrange 3 equal-width sprite poses side-by-side horizontally (South front view, North back view, East side view) with clear spacing.'
      : frameCount > 1
        ? `Arrange ${frameCount} equal-width horizontal animation frames side-by-side in a clean sprite strip.`
        : 'Single centered sprite object.';

  const sizeHint = `Designed to downsample cleanly to ${targetWidth}x${targetHeight} pixels per frame.`;
  const fullPrompt = `${worldBible.artStylePrefix} Category: ${category}. ${layoutDirective} ${sizeHint} Subject: ${prompt}`;

  const safeId = safeSegment(id, `sprite_${Date.now()}`);
  const { rawCacheDir } = getActivePaths();
  const rawFile = path.join(rawCacheDir, `${safeId}.png`);

  const ai = getAiClient();
  if (ai) {
    try {
      let referenceBase64: string | null = null;
      if (referenceRawPath) {
        const refFile = path.join(rawCacheDir, path.basename(referenceRawPath));
        if (fs.existsSync(refFile)) {
          referenceBase64 = fs.readFileSync(refFile).toString('base64');
        }
      }

      const interaction = await ai.interactions.create({
        model,
        input: referenceBase64
          ? [
              { type: 'text', text: fullPrompt },
              { type: 'image', mime_type: 'image/png', data: referenceBase64 },
            ]
          : fullPrompt,
        ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
      });

      const generated = interaction.output_image;
      if (generated?.data) {
        const rawBuffer = Buffer.from(generated.data, 'base64');
        fs.writeFileSync(rawFile, rawBuffer);
        return {
          rawBuffer,
          rawCachePath: `/raw-cache/${safeId}.png`,
          fullPrompt,
          modelUsed: model,
          interactionId: interaction.id ?? null,
          aiMode: 'gemini',
        };
      }
    } catch (err) {
      const msg = (err as Error).message || 'Gemini image error';
      const rawBuffer = await generateProceduralPromptSprite(
        prompt,
        targetWidth,
        targetHeight,
        frameCount,
      );
      fs.writeFileSync(rawFile, rawBuffer);
      return {
        rawBuffer,
        rawCachePath: `/raw-cache/${safeId}.png`,
        fullPrompt,
        modelUsed: `${model} (fallback)`,
        interactionId: null,
        aiMode: 'procedural_fallback',
        note: `Gemini API returned an error (${msg}); generated procedural 16-bit fallback sprite.`,
      };
    }
  }

  const rawBuffer = await generateProceduralPromptSprite(
    prompt,
    targetWidth,
    targetHeight,
    frameCount,
  );
  fs.writeFileSync(rawFile, rawBuffer);

  return {
    rawBuffer,
    rawCachePath: `/raw-cache/${safeId}.png`,
    fullPrompt,
    modelUsed: 'procedural-16bit-preview',
    interactionId: null,
    aiMode: 'procedural_fallback',
    note: 'GEMINI_API_KEY not set — generated local 16-bit pixel preview into raw-cache for quantizer testing.',
  };
}
