import Image from "next/image";
import s from "./winter.module.css";

export type BaubleColor = "orange" | "blue" | "white" | "gold";
export type Bauble = { x: string; len: number; size: number; c: BaubleColor; t?: number; right?: boolean };

// Размеры кадров после обрезки (public/landing/bauble-*.webp) — у всех одинаковые.
const W = 300, H = 400;

/** Ёлочные шары на нитях, покачиваются (рендеры Blender). Родителю нужен position: relative. */
export default function Baubles({ items, className = "" }: { items: Bauble[]; className?: string }) {
  return (
    <div className={`${s.baubles} ${className}`} aria-hidden="true">
      {items.map((b, i) => (
        <div
          key={i}
          className={s.bauble}
          style={{ [b.right ? "right" : "left"]: b.x, width: b.size, ["--len" as string]: `${b.len}px`, ["--t" as string]: `${b.t ?? 4 + (i % 3) * 0.7}s`, ["--d" as string]: `${-i * 0.9}s` }}
        >
          <i className={s.string} />
          <Image src={`/landing/bauble-${b.c} quality={90}.webp`} width={W} height={H} sizes={`${b.size}px`} alt="" />
        </div>
      ))}
    </div>
  );
}
