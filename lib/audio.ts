// Запись ответа → WAV 16 кГц моно: его понимают все сервисы распознавания, и две минуты речи
// занимают меньше 4 МБ. Аудио уходит только на распознавание и нигде не хранится.

/** PCM (−1…1) → файл WAV 16 бит. */
export function pcmToWav(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // моно
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/** Запись браузера (webm/ogg/mp4) → WAV 16 кГц моно и длительность в секундах. */
export async function toWav16k(blob: Blob): Promise<{ wav: Blob; durationSec: number }> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const rate = 16000;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    const wav = pcmToWav(rendered.getChannelData(0), rate);
    return { wav: new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" }), durationSec: Math.round(decoded.duration * 10) / 10 };
  } finally {
    ctx.close().catch(() => {});
  }
}
