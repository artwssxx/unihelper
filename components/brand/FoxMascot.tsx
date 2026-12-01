"use client";

// Юни — лис-маскот UniHelper с кубиками-«гербами» вузов. Состояния:
//  idle — играет: стучит лапой по кубику, подбрасывает и ловит кубик с книгой, следит за ним глазами,
//         кубики вокруг качаются и подпрыгивают; моргает, подмигивает, шевелит ушами и хвостом;
//  wave — машет лапой; thinking — смотрит вверх, «печатает» лапой, над головой точки; happy — щурится и прыгает.
// Нажатие — короткая радость. Анимации — CSS (.fx-* в globals.css), вне экрана ставятся на паузу,
// при prefers-reduced-motion выключены. variant: scene — с кубиками вокруг, solo — только лис.

import { useEffect, useId, useRef, useState } from "react";
import { Block, FoxHead, o, SYM, v, type FoxMood } from "./foxParts";

const TAIL = "M604,792 C708,806 806,766 848,680 C884,606 872,526 828,476 C800,446 756,446 742,474 C768,536 760,604 722,652 C690,694 652,714 610,724 Z";
const VIEW = { scene: "150 150 820 730", solo: "170 150 730 720" } as const;
const furStroke = (w: number) => ({ fill: "none", stroke: "var(--fx-fur)", strokeWidth: w, strokeLinecap: "round" as const });

export default function FoxMascot({
  mood = "idle",
  variant = "scene",
  className = "",
  playful = true,
  label = "Юни — лисёнок UniHelper",
}: {
  mood?: FoxMood;
  variant?: keyof typeof VIEW;
  className?: string;
  playful?: boolean;
  label?: string;
}) {
  const clip = `fx${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ref = useRef<SVGSVGElement>(null);
  const [poke, setPoke] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!poke) return;
    const t = setTimeout(() => setPoke(false), 1300);
    return () => clearTimeout(t);
  }, [poke]);

  const m: FoxMood = poke ? "happy" : mood;
  const scene = variant === "scene";
  return (
    <svg
      ref={ref}
      viewBox={VIEW[variant]}
      className={`fx fx-mascot fx-${m} ${playful ? "cursor-pointer" : ""} ${className}`}
      data-paused={visible ? undefined : "1"}
      role="img"
      aria-label={label}
      onPointerDown={playful ? () => setPoke(true) : undefined}
    >
      <defs>
        <clipPath id={clip}><path d={TAIL} /></clipPath>
      </defs>
      {scene ? <ellipse cx="510" cy="850" rx="380" ry="22" style={v("shadow")} /> : <ellipse cx="560" cy="846" rx="250" ry="20" style={v("shadow")} />}

      <g className="fx-bounce" style={o(500, 850)}>
        <g className="fx-tail" style={o(612, 760)}>
          <path d={TAIL} style={v("fur")} />
          <g clipPath={`url(#${clip})`}>
            <circle cx="806" cy="474" r="80" style={v("cream")} />
            <path d="M604,792 C690,800 770,776 814,722 C770,744 700,752 640,742 Z" style={v("fur-2")} opacity={0.35} />
          </g>
        </g>
        <g className="fx-breathe" style={o(500, 830)}>
          <path d="M500,580 C600,580 640,670 632,760 C628,806 590,830 500,830 C410,830 372,806 368,760 C360,670 400,580 500,580 Z" style={v("fur")} />
          <path d="M500,640 C552,640 576,690 574,748 C572,792 548,816 500,816 C452,816 428,792 426,748 C424,690 448,640 500,640 Z" style={v("cream")} />
        </g>
        <ellipse cx="452" cy="828" rx="44" ry="26" style={v("deep")} />
        <ellipse cx="548" cy="828" rx="44" ry="26" style={v("deep")} />

        {/* левая лапа с кубиком-книгой: подбрасывает и ловит */}
        <g className="fx-arm-l" style={o(418, 650)}>
          <path d="M418,650 C392,610 368,580 340,552" style={furStroke(52)} />
          <g className="fx-toss" style={o(284, 454)}>
            <Block x={214} y={384} w={140} h={140} c="red" rot={-14}>{SYM.bookShield("red")}</Block>
          </g>
          <circle cx="338" cy="530" r="30" style={v("deep")} />
        </g>
        <g className="fx-lines" style={o(232, 344)}>
          <path d="M206,368 L186,336 M236,350 L230,312 M262,352 L276,318" style={furStroke(12)} />
        </g>

        <FoxHead mood={m} />

        {/* правая лапа на кубике с гербом: постукивает */}
        <g className="fx-crest" style={o(668, 798)}>
          <Block x={600} y={656} w={136} h={132} c="navy">{SYM.crestShield("navy")}</Block>
        </g>
        <g className="fx-arm-r" style={o(582, 656)}>
          <path d="M582,656 C600,650 622,648 642,652" style={furStroke(46)} />
          <ellipse cx="652" cy="656" rx="32" ry="22" style={v("deep")} />
        </g>
      </g>

      {scene && (
        <>
          <g className="fx-b-green"><Block x={170} y={690} w={140} h={140} c="green">{SYM.leaf()}</Block></g>
          <g className="fx-b-crown" style={o(251, 698)}><Block x={186} y={560} w={130} h={128} c="indigo">{SYM.crown()}</Block></g>
          <g className="fx-b-badge" style={o(400, 792)}>
            <circle cx="400" cy="800" r="66" style={v("orange-2")} />
            <circle cx="400" cy="792" r="66" style={v("orange")} />
            <g transform="translate(400,790)">{SYM.chevronShield()}</g>
          </g>
          <g className="fx-b-books" style={o(776, 848)}><Block x={712} y={714} w={128} h={124} c="brick">{SYM.booksShield()}</Block></g>
          <g className="fx-b-y" style={o(894, 848)}><Block x={836} y={724} w={116} h={114} c="blue">{SYM.Y()}</Block></g>
        </>
      )}

      {m === "thinking" && (
        <g className="fx-dots">
          <circle cx="700" cy="236" r="10" style={v("bubble")} />
          <circle cx="730" cy="204" r="13" style={v("bubble")} />
          <circle cx="766" cy="174" r="16" style={v("bubble")} />
        </g>
      )}
    </svg>
  );
}
