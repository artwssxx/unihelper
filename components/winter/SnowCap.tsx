import s from "./winter.module.css";

/** Снежная шапка на верхнем крае карточки (родителю нужен position: relative). inside — внутри края, для карточек с overflow: hidden. */
export default function SnowCap({ inside = false, seed = 0 }: { inside?: boolean; seed?: number }) {
  const shapes = [
    "M0 14 C6 6 14 4 22 7 C30 2 42 1 52 5 C60 1 72 0 82 4 C92 0 104 2 112 6 C122 2 134 3 142 7 C152 3 164 4 172 8 C182 5 192 7 200 13 L200 18 L0 18 Z",
    "M0 13 C8 5 18 3 28 6 C38 1 50 2 60 6 C70 3 80 1 92 5 C102 2 114 3 124 7 C134 2 148 2 158 6 C170 3 186 5 200 14 L200 18 L0 18 Z",
  ];
  return (
    <svg className={`${s.cap} ${inside ? s.capIn : ""}`} viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`snowcap${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dde6fb" />
        </linearGradient>
      </defs>
      <path d={shapes[seed % shapes.length]} fill={`url(#snowcap${seed})`} />
      {/* капли подтаявшего снега */}
      <path d="M38 17 q2 6 4 0 M118 17 q1.6 5 3.2 0 M164 17 q1.4 4 2.8 0" fill="#eef3ff" />
    </svg>
  );
}
