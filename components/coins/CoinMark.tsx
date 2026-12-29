import { COIN, COIN_FOX } from "@/lib/coinMark";

// Значок UniCoin — та же монета, что на рендере (золотой ободок, синее поле, золотой лис в шапочке).
// Без хуков: рисуется где угодно (и через I.Coin). Градиенты с постоянными id: одинаковые <defs> на странице
// не мешают друг другу. Цвета — металла и эмали монеты, а не темы: монета одинаковая днём и ночью.
export default function CoinMark({ size = 18, className, title }: { size?: number; className?: string; title?: string }) {
  const { colors: c, fox } = COIN;
  const fine = size >= 26; // бусины и грудка лиса — только там, где их видно
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} focusable="false" style={{ flex: "none" }}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id="uhc-gold" x1="0.15" y1="0.05" x2="0.85" y2="0.95">
          <stop offset="0" stopColor={c.gold[0]} />
          <stop offset="0.45" stopColor={c.gold[1]} />
          <stop offset="1" stopColor={c.gold[2]} />
        </linearGradient>
        <radialGradient id="uhc-field" cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor={c.field[0]} />
          <stop offset="0.6" stopColor={c.field[1]} />
          <stop offset="1" stopColor={c.field[2]} />
        </radialGradient>
        <linearGradient id="uhc-fox" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor={c.foxGold[0]} />
          <stop offset="1" stopColor={c.foxGold[1]} />
        </linearGradient>
        <clipPath id="uhc-clip">
          <circle cx="50" cy="50" r={COIN.fieldR} />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r={COIN.rimR} fill="url(#uhc-gold)" />
      <circle cx="50" cy="50" r={COIN.rimR - 1.2} fill="none" stroke={c.rim} strokeWidth="2.4" opacity="0.55" />
      {fine && <circle cx="50" cy="50" r={COIN.beadR} fill="none" stroke={c.bead} strokeWidth="2" strokeLinecap="round" strokeDasharray="0.01 4.6" opacity="0.9" />}
      <circle cx="50" cy="50" r={COIN.fieldR + 1.6} fill={c.rim} opacity="0.5" />
      <circle cx="50" cy="50" r={COIN.fieldR} fill="url(#uhc-field)" />
      <g clipPath="url(#uhc-clip)">
        <g transform={`translate(${fox.x} ${fox.y}) scale(${fox.scale})`}>
          <path d={COIN_FOX.fox} fill="url(#uhc-fox)" />
          {fine && <path d={COIN_FOX.fur} fill={c.fur} />}
          <path d={COIN_FOX.cap} fill={c.cap} />
        </g>
      </g>
      <path d="M17 38a35 35 0 0 1 30-27" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}
