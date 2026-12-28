// Логотип UniHelper — лис в шапочке выпускника (профиль). Вектор из brand/logo/source (logo.mjs → logoPaths.ts).
// Внутри ушей — прозрачно: на светлом фоне уши светлые, на тёмном — тёмные, как в исходном логотипе.
// Без хуков: годится и для серверных страниц. size — высота; ширина по пропорциям знака.

import { LOGO_H, LOGO_LAYERS, LOGO_W } from "./logoPaths";

export default function LogoMark({ size = 32, className = "", label }: { size?: number; className?: string; label?: string }) {
  return (
    <svg
      viewBox={`0 0 ${LOGO_W} ${LOGO_H}`}
      width={Math.round((size * LOGO_W) / LOGO_H)}
      height={size}
      className={`flex-none ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {LOGO_LAYERS.map((l, i) => (
        <path key={i} d={l.d} fillRule="evenodd" style={{ fill: `var(--lg-${l.token}, ${l.hex})` }} />
      ))}
    </svg>
  );
}
