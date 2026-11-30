import { describe, expect, it } from "vitest";
import { pcmToWav } from "./audio";

describe("WAV для распознавания речи", () => {
  it("заголовок PCM 16 бит моно и отсчёты", () => {
    const wav = pcmToWav(new Float32Array([0, 1, -1, 0.5]), 16000);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(40, true)).toBe(8);
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([0, 32767, -32768, 16383]);
    expect(wav.length).toBe(52);
  });
});
