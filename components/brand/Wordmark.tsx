// Надпись UniHelper как в логотипе: «Uni» цветом текста, «Helper» — градиентом сайта. Не переводится.
export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-tight ${className}`} translate="no">
      Uni<span className="wm-helper">Helper</span>
    </span>
  );
}
