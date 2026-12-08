/**
 * Pure TypeScript 16-bit SNES chiptune PCM WAV synthesizer for starter music
 * and offline demo fallback when GEMINI_API_KEY is not configured.
 */

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function synthesizeChiptuneWav(params: {
  mood: string;
  tempo: number;
  durationSec?: number;
}): Buffer {
  const sampleRate = 22050;
  const tempo = Math.max(70, Math.min(180, params.tempo || 116));
  const stepSec = 60 / tempo / 2; // eighth-note step
  const steps = Math.max(16, Math.round((params.durationSec ?? 16) / stepSec / 16) * 16);
  const totalSamples = Math.floor(steps * stepSec * sampleRate);

  const moodLower = params.mood.toLowerCase();
  const isDungeon =
    moodLower.includes('dungeon') ||
    moodLower.includes('crystal') ||
    moodLower.includes('mysterious') ||
    moodLower.includes('boss') ||
    moodLower.includes('dark');

  // Scale intervals (heroic Dorian/Major vs mysterious Phrygian/Minor)
  const leadPattern = isDungeon
    ? [62, 65, 69, 68, 65, 64, 62, 60, 62, 65, 70, 69, 65, 64, 62, 57]
    : [67, 71, 74, 72, 71, 69, 67, 62, 67, 71, 76, 74, 72, 71, 69, 67];

  const bassPattern = isDungeon
    ? [38, 38, 45, 38, 41, 41, 45, 41, 40, 40, 44, 40, 38, 38, 45, 38]
    : [43, 43, 50, 43, 48, 48, 52, 48, 45, 45, 50, 45, 43, 43, 50, 47];

  const pcm = new Int16Array(totalSamples * 2); // stereo

  let leadPhase = 0;
  let bassPhase = 0;
  let arpPhase = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepSec);
    const localStepT = t - stepIdx * stepSec;
    const env = Math.min(1, localStepT * 60) * Math.exp(-localStepT * 4.2);

    const leadMidi = leadPattern[stepIdx % leadPattern.length];
    const bassMidi = bassPattern[Math.floor(stepIdx / 2) % bassPattern.length];
    const arpMidi = leadMidi + ((stepIdx % 3 === 0) ? 7 : 4);

    const fLead = midiToFreq(leadMidi);
    const fBass = midiToFreq(bassMidi);
    const fArp = midiToFreq(arpMidi);

    leadPhase = (leadPhase + fLead / sampleRate) % 1;
    bassPhase = (bassPhase + fBass / sampleRate) % 1;
    arpPhase = (arpPhase + fArp / sampleRate) % 1;

    // 25% pulse wave for SNES lead, triangle for bass, gentle sine-square for arp
    const leadWave = leadPhase < 0.25 ? 1 : -1;
    const bassWave = 1 - 4 * Math.abs(bassPhase - 0.5);
    const arpWave = Math.sin(arpPhase * Math.PI * 2);

    const left = leadWave * 0.16 * env + bassWave * 0.22 + arpWave * 0.08 * env;
    const right = leadWave * 0.14 * env + bassWave * 0.22 + arpWave * 0.1 * env;

    pcm[i * 2] = Math.max(-32767, Math.min(32767, Math.round(left * 32767)));
    pcm[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(right * 32767)));
  }

  // Standard 44-byte WAV header
  const dataSize = pcm.length * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(2, 22); // stereo
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < pcm.length; i++) {
    wav.writeInt16LE(pcm[i], 44 + i * 2);
  }

  return wav;
}
