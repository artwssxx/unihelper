// Голова лиса-маскота Юни в шапочке (аватар Юни в AI Advisor; логотип сайта — LogoMark). Живой: моргает, иногда подмигивает, шевелит ушами,
// качает кисточкой и изредка наклоняет голову; при наведении на ссылку с логотипом — кивает.
// Только CSS-анимации (globals.css, .fx-*), без хуков — работает и в серверных страницах.

import { FoxHead, type FoxMood } from "./foxParts";

export default function FoxMark({ size = 28, mood = "idle", animated = true, className = "", label }: { size?: number; mood?: FoxMood; animated?: boolean; className?: string; label?: string }) {
  return (
    <svg
      viewBox="305 198 390 390"
      width={size}
      height={size}
      className={`fx fx-mark fx-${mood}${animated ? "" : " fx-static"} ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <FoxHead mood={mood} />
    </svg>
  );
}
