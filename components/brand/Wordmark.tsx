// Надпись как в логотипе: «uni» — оранжевым лиса, «Helper» — цветом текста (на тёмном — белым). Не переводится.
export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-tight ${className}`} translate="no">
      <span className="wm-uni">uni</span>Helper
    </span>
  );
}
