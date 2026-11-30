// Разбор описания ивента на абзацы и списки (чистая функция). Абзацы разделяет пустая строка;
// строки, начинающиеся с «-», «•», «–», «—», «*» или «1.», «2)», собираются в список. Остальные переносы сохраняются.

export type EventBlock = { kind: "p"; text: string } | { kind: "list"; items: string[] };

const BULLET = /^\s*(?:[-•–—*·▪●◦]|\d{1,2}[.)])\s+/;

export function eventBlocks(text: string): EventBlock[] {
  const out: EventBlock[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    let para: string[] = [];
    let list: string[] = [];
    const flushP = () => { if (para.join("").trim()) out.push({ kind: "p", text: para.join("\n").trim() }); para = []; };
    const flushL = () => { if (list.length) out.push({ kind: "list", items: list }); list = []; };
    for (const line of chunk.split("\n")) {
      if (BULLET.test(line)) {
        flushP();
        list.push(line.replace(BULLET, "").trim());
      } else if (list.length && /^\s{2,}\S/.test(line)) {
        list[list.length - 1] += ` ${line.trim()}`; // продолжение пункта с отступом
      } else {
        flushL();
        para.push(line);
      }
    }
    flushP();
    flushL();
  }
  return out;
}
