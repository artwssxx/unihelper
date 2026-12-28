"use client";

// Смена темы как смена дня и ночи (~1,1 с):
//  в ночь — солнце садится, внизу закатное зарево, ночь опускается на страницу сверху вниз, загораются звёзды;
//  в день — луна уходит, солнце встаёт из-за горизонта с золотым светом, день поднимается снизу вверх.
// Страница меняется через View Transitions (новая тема проявляется маской), небо — отдельный слой поверх (.dn-sky).
// Без View Transitions — то же небо и вуаль, тема меняется в середине. При reduced-motion — сразу, без анимации.

export type Theme = "light" | "dark";

const DUR = 1100;

function sky(to: Theme, veil: boolean): HTMLElement {
  const el = document.createElement("div");
  el.className = `dn-sky ${to === "dark" ? "dn-night" : "dn-day"}${veil ? " dn-veiled" : ""}`;
  el.setAttribute("aria-hidden", "true");
  const stars = to === "dark"
    ? Array.from({ length: 14 }, (_, i) => `<i class="dn-star" style="left:${(i * 37 + 11) % 96 + 2}%;top:${(i * 23 + 7) % 52 + 4}%;--d:${(0.35 + (i % 5) * 0.07).toFixed(2)}s;--s:${i % 4 === 0 ? 3 : 2}px"></i>`).join("")
    : "";
  el.innerHTML = `${veil ? '<i class="dn-veil"></i>' : ""}<i class="dn-glow"></i><i class="dn-sun"></i><i class="dn-moon"></i>${stars}`;
  return el;
}

export function switchTheme(to: Theme) {
  const root = document.documentElement;
  const apply = () => {
    root.dataset.theme = to;
    try {
      localStorage.setItem("uh-theme", to);
    } catch {}
  };
  if (root.dataset.dn || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  root.dataset.dn = to === "dark" ? "night" : "day";
  const done = (el: HTMLElement) => {
    el.remove();
    delete root.dataset.dn;
  };
  if (doc.startViewTransition) {
    const el = sky(to, false);
    try {
      const vt = doc.startViewTransition(() => {
        apply();
        document.body.appendChild(el);
      });
      vt.finished.finally(() => done(el));
      return;
    } catch {
      el.remove();
    }
  }
  // Без View Transitions: небо с вуалью поверх, тема меняется, пока вуаль плотнее всего.
  const el = sky(to, true);
  document.body.appendChild(el);
  setTimeout(apply, DUR * 0.45);
  setTimeout(() => done(el), DUR + 50);
}
