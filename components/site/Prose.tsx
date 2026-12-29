// Простой текст статьи: абзацы через пустую строку, «## » — подзаголовок, строки с «- » — список, «> » — цитата.
// Никакого HTML из текста: всё выводится как обычный текст, поэтому вставить разметку или скрипт нельзя.
// Вид задаёт страница через className (журнал — .prose в components/blog/magazine.module.css: буквица у первого
// абзаца, отбивки у подзаголовков и цитат). Здесь без стилей: разбор проверяется тестами без сборки CSS.

type Block = { type: "h"; text: string } | { type: "p"; text: string } | { type: "ul"; items: string[] } | { type: "q"; text: string };

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of body.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.length === 1 && lines[0].startsWith("## ")) {
      blocks.push({ type: "h", text: lines[0].slice(3).trim() });
      continue;
    }
    if (lines.every((l) => l.startsWith("- "))) {
      blocks.push({ type: "ul", items: lines.map((l) => l.slice(2).trim()) });
      continue;
    }
    // Цитата: каждая строка блока начинается с «> » — одна цитата (строки склеиваются пробелом).
    if (lines.every((l) => l.startsWith("> "))) {
      blocks.push({ type: "q", text: lines.map((l) => l.slice(2).trim()).join(" ") });
      continue;
    }
    for (const l of lines) {
      if (l.startsWith("## ")) blocks.push({ type: "h", text: l.slice(3).trim() });
      else blocks.push({ type: "p", text: l });
    }
  }
  return blocks;
}

export function headings(body: string): { id: string; text: string }[] {
  return parseBody(body)
    .filter((b): b is { type: "h"; text: string } => b.type === "h")
    .map((b, i) => ({ id: `s${i + 1}`, text: b.text }));
}

export default function Prose({ body, className }: { body: string; className?: string }) {
  let h = 0;
  return (
    <div className={className}>
      {parseBody(body).map((b, i) => {
        if (b.type === "h") {
          h++;
          return <h2 key={i} id={`s${h}`}>{b.text}</h2>;
        }
        if (b.type === "ul") {
          return (
            <ul key={i}>
              {b.items.map((x, j) => <li key={j}>{x}</li>)}
            </ul>
          );
        }
        if (b.type === "q") return <blockquote key={i}><p>{b.text}</p></blockquote>;
        return <p key={i}>{b.text}</p>;
      })}
    </div>
  );
}
