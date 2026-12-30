import type { ListeningMap as MapSpec, MapKind } from "@/lib/mocks/listeningMap";

// Карта IELTS Listening Part 2 — своя SVG-схема по данным кода (lib/mocks/listeningMap): сетка мест, главная дорожка
// от входа на север, подписанные ориентиры и места с буквами A–H. Цвета — токены (обе темы).
// answers — в разборе: буква → название места (правильные ответы после сдачи).

const FILL: Record<MapKind, string> = {
  building: "var(--pri-tint)",
  water: "color-mix(in srgb, var(--pri) 22%, var(--surface))",
  green: "var(--green-soft)",
  parking: "var(--line-3)",
  plain: "var(--surface)",
};

export default function ListeningMap({ map, answers, className }: { map: MapSpec; answers?: Record<string, string>; className?: string }) {
  const CW = 150, CH = 96, GAP = 14, AV = 40, PAD = 18, TOP = 50;
  const colX = (c: number) => PAD + c * (CW + GAP) + (c > 1 ? AV - GAP : 0);
  const rowY = (r: number) => TOP + r * (CH + GAP);
  const W = colX(map.cols - 1) + CW + PAD;
  const H = rowY(map.rows - 1) + CH + 46;
  const avStart = colX(1) + CW, avX = avStart + AV / 2;
  return (
    // На телефоне карта не сжимается до мелкого шрифта — её можно прокрутить вбок.
    <figure className={`overflow-x-auto ${className ?? ""}`} translate="no">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`Карта: ${map.title}. Север сверху, вход внизу посередине.`}>
        <rect x={4} y={TOP - 14} width={W - 8} height={H - TOP + 4} rx={18} style={{ fill: "var(--bg2)", stroke: "var(--line-2)" }} strokeWidth={1.5} />
        {/* Главная дорожка: от входа на север. */}
        <rect x={avStart + 5} y={TOP - 14} width={AV - 10} height={H - TOP + 4} style={{ fill: "var(--surface)", stroke: "var(--line-2)" }} strokeDasharray="6 5" />
        <text x={avX + 4} y={TOP + 30} fontSize={11} fontWeight={700} transform={`rotate(-90 ${avX + 4} ${TOP + 30})`} textAnchor="end" style={{ fill: "var(--muted)" }}>Main path</text>
        {map.cells.map((cell) => {
          const x = colX(cell.c), y = rowY(cell.r);
          const named = answers && cell.letter ? answers[cell.letter] : undefined;
          return (
            <g key={`${cell.r}-${cell.c}`}>
              <rect x={x} y={y} width={CW} height={CH} rx={12} style={{ fill: FILL[cell.kind], stroke: cell.letter ? "var(--line-2)" : "var(--primary-mid)" }} strokeWidth={1.5} strokeDasharray={cell.letter ? "5 4" : undefined} />
              {cell.label && (
                <text x={x + CW / 2} y={y + CH / 2 + 5} textAnchor="middle" fontSize={15} fontWeight={700} style={{ fill: "var(--ink)" }}>{cell.label}</text>
              )}
              {cell.letter && (
                <>
                  <circle cx={x + CW / 2} cy={y + (named ? CH / 2 - 12 : CH / 2)} r={17} style={{ fill: "var(--inv)" }} />
                  <text x={x + CW / 2} y={y + (named ? CH / 2 - 6 : CH / 2 + 6)} textAnchor="middle" fontSize={17} fontWeight={800} style={{ fill: "var(--inv-text)" }}>{cell.letter}</text>
                  {named && <text x={x + CW / 2} y={y + CH - 14} textAnchor="middle" fontSize={13} fontWeight={700} style={{ fill: "var(--green)" }}>{named}</text>}
                </>
              )}
            </g>
          );
        })}
        {/* Север и вход. */}
        <g transform={`translate(${W - 40} 6)`}>
          <path d="M0 22 L7 2 L14 22 L7 16 Z" style={{ fill: "var(--ink)" }} />
          <text x={-6} y={18} textAnchor="end" fontSize={13} fontWeight={800} style={{ fill: "var(--ink)" }}>N</text>
        </g>
        <text x={PAD} y={24} fontSize={16} fontWeight={800} style={{ fill: "var(--ink)" }}>{map.title}</text>
        <rect x={avX - 53} y={H - 30} width={106} height={24} rx={8} style={{ fill: "var(--acc-tint)", stroke: "var(--acc)" }} />
        <text x={avX} y={H - 13} textAnchor="middle" fontSize={12} fontWeight={800} style={{ fill: "var(--acc-text)" }}>{map.entrance}</text>
      </svg>
    </figure>
  );
}
