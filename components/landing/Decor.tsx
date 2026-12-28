"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import Baubles, { type Bauble } from "@/components/winter/Baubles";
import { useWinter } from "@/lib/useSeason";
import d from "./decor.module.css";

// Дневное небо светлой темы и зимние шары первого экрана. Картинки — рендеры Blender (brand/render/scenes.py).

type V = CSSProperties & Record<`--${string}`, string>;
const pos = (x: Partial<Record<"left" | "right" | "top" | "bottom", string>>, v: Record<string, string> = {}): V =>
  ({ ...x, ...Object.fromEntries(Object.entries(v).map(([k, val]) => [`--${k}`, val])) }) as V;

function Balloon({ c, style, far = false, className = "" }: { c: "orange" | "blue"; style: V; far?: boolean; className?: string }) {
  return (
    <div className={`${d.day} ${d.balloon} ${far ? d.far : ""} ${className}`} style={style} aria-hidden="true">
      <Image src={`/landing/balloon-${c} quality={90}.webp`} width={420} height={640} sizes="120px" alt="" />
    </div>
  );
}
const Puff = ({ style, className = "" }: { style: V; className?: string }) => <div className={`${d.day} ${d.puff} ${className}`} style={style} aria-hidden="true" />;
const Glint = ({ style, className = "" }: { style: V; className?: string }) => <div className={`${d.day} ${d.glint} ${className}`} style={style} aria-hidden="true" />;

function Flight({ style, className = "" }: { style: V; className?: string }) {
  return (
    <div className={`${d.day} ${d.flight} ${className}`} style={style} aria-hidden="true">
      <svg viewBox="0 0 300 100" preserveAspectRatio="none"><path className={d.trail} d="M0 92 C 70 90, 120 70, 160 52 S 250 18, 284 8" /></svg>
      <div className={d.plane}><Image src="/landing/plane.webp" quality={90} width={400} height={260} sizes="90px" alt="" /></div>
    </div>
  );
}

/** Первый экран: воздушные шары между облаками (днём) и ёлочные шары на нитях (зимой). Ставится до передних облаков. */
export function HeroDecor() {
  const w = useWinter();
  return (
    <>
      <Balloon c="orange" far className={d.dOnly} style={pos({ left: "41%", top: "15%" }, { w: "64px", t: "11s", dx: "18px" })} />
      <Balloon c="blue" className={d.dOnly} style={pos({ right: "3%", top: "50%" }, { w: "86px", t: "9s", d: "-3s", dx: "-12px" })} />
      <Balloon c="blue" far className={d.mOnly} style={pos({ left: "5%", top: "190px" }, { w: "40px", t: "10s" })} />
      <Balloon c="orange" className={d.mOnly} style={pos({ right: "4%", top: "270px" }, { w: "48px", t: "8s", d: "-2s", dx: "-10px" })} />
      <Glint className={d.dOnly} style={pos({ left: "50%", top: "30%" }, { w: "30px", d: "-1s" })} />
      <Glint style={pos({ right: "12%", top: "16%" }, { w: "40px", d: "-2.6s" })} />
      {w.decor && <Baubles items={HERO} className={d.dOnly} />}
      {w.decor && <Baubles items={HERO_M} className={d.mOnly} />}
    </>
  );
}
const HERO: Bauble[] = [
  { x: "2.5%", len: 150, size: 44, c: "white", t: 5.2 },
  { x: "31%", len: 70, size: 34, c: "blue", t: 4.4 },
  { x: "54%", len: 108, size: 60, c: "white", t: 5.8 },
  { x: "71%", len: 196, size: 50, c: "blue", t: 4.9 },
  { x: "89%", len: 128, size: 68, c: "orange", t: 6.3 },
];
const HERO_M: Bauble[] = [
  { x: "4%", len: 70, size: 30, c: "white", t: 4.6 },
  { x: "82%", len: 64, size: 38, c: "orange", t: 5.4 },
  { x: "93%", len: 120, size: 26, c: "blue", t: 4.2 },
];

/** Декор секций днём: облачка, шары, самолётик, блики. */
export function DayDecor({ v }: { v: "fit" | "features" | "daily" | "pricing" | "final" }) {
  if (v === "fit")
    return (
      <>
        <Puff style={pos({ right: "6%", top: "40px" }, { w: "150px", dx: "-50px" })} />
        <Puff className={d.dOnly} style={pos({ left: "-30px", top: "62%" }, { w: "120px", dx: "40px", o: "0.8" })} />
        <Glint style={pos({ right: "22%", top: "18px" }, { w: "28px", d: "-1.5s" })} />
      </>
    );
  if (v === "features")
    return (
      <>
        <Flight className={d.dOnly} style={pos({ right: "4%", top: "26px" }, { w: "380px" })} />
        <Flight className={d.mOnly} style={pos({ right: "4%", top: "8px" }, { w: "200px" })} />
        <Puff className={d.dOnly} style={pos({ left: "44%", top: "24px" }, { w: "110px", dx: "50px", o: "0.75" })} />
      </>
    );
  if (v === "daily")
    return (
      <>
        <Balloon c="orange" far className={d.dOnly} style={pos({ right: "3%", top: "20px" }, { w: "58px", t: "10s" })} />
        <Puff style={pos({ right: "14%", top: "70px" }, { w: "130px", dx: "-40px" })} />
      </>
    );
  if (v === "pricing")
    return (
      <>
        <Balloon c="blue" far style={pos({ right: "6%", top: "24px" }, { w: "52px", t: "9s" })} />
        <Puff className={d.dOnly} style={pos({ left: "40%", top: "36px" }, { w: "140px", dx: "-60px", o: "0.85" })} />
        <Glint style={pos({ left: "30%", top: "20px" }, { w: "26px", d: "-3s" })} />
      </>
    );
  return (
    <>
      <Balloon c="blue" className={d.dOnly} style={pos({ left: "16%", top: "60px" }, { w: "74px", t: "10s" })} />
      <Balloon c="orange" far style={pos({ right: "14%", top: "30px" }, { w: "54px", t: "8.5s", d: "-4s" })} />
      <Glint style={pos({ left: "36%", top: "50px" }, { w: "34px", d: "-2s" })} />
    </>
  );
}
