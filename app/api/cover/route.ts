import { NextResponse } from "next/server";
import sharp from "sharp";
import { COVER_WIDTHS, coverPlan, frameColors, isOurCover, type CoverWidth } from "@/lib/coverLayout";

// Обложка ивента в одном виде (16:9, нужной ширины): почти 16:9 — заполнить кадр умной обрезкой;
// афиша и квадрат — целиком на спокойном фоне её цветов, со скруглением и мягкой тенью. Увеличение —
// lanczos3 + лёгкая резкость (мелкие картинки не «мылятся»). Оригинал в хранилище не трогаем;
// CDN кеширует результат: у загруженной обложки имя не меняется. Любая ошибка — отдаём оригинал.

export const runtime = "nodejs";
const MAX_BYTES = 15 * 1024 * 1024;

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const u = sp.get("u") ?? "";
  const w = Number(sp.get("w")) as CoverWidth;
  if (!COVER_WIDTHS.includes(w) || !isOurCover(u, process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const original = () => NextResponse.redirect(u, { status: 302, headers: { "cache-control": "public, max-age=300" } });
  const res = await fetch(u, { signal: AbortSignal.timeout(8000) }).catch((e) => { console.error("[cover] fetch", String(e)); return null; });
  if (!res?.ok) { console.error("[cover] fetch status", res?.status); return original(); }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > MAX_BYTES) return original();
  try {
    const out = await render(buf, w);
    return new NextResponse(new Uint8Array(out), {
      headers: {
        "content-type": "image/webp",
        "cache-control": "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400, immutable",
      },
    });
  } catch (e) {
    console.error("[cover] render", e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    return original();
  }
}

async function render(input: Buffer, outW: number): Promise<Buffer> {
  // Поворот по EXIF сразу — дальше размеры уже «как видит человек».
  const { data, info } = await sharp(input, { failOn: "none", limitInputPixels: 60_000_000 }).rotate().toBuffer({ resolveWithObject: true });
  const plan = coverPlan(info.width, info.height, outW);
  if (plan.mode === "crop") {
    return sharp(data)
      .resize(plan.w, plan.h, { fit: "cover", position: sharp.strategy.attention, kernel: "lanczos3" })
      .sharpen({ sigma: 0.6 })
      .webp({ quality: 84, effort: 5 })
      .toBuffer();
  }
  const { box } = plan;
  const upscale = box.w > info.width || box.h > info.height;
  const radius = Math.round(plan.h * 0.028);
  // Маска скругления — по фактическому размеру после resize: из-за округления он бывает на пиксель меньше
  // плана, и маска больше картинки роняет composite («must have same dimensions or smaller»).
  const sized = await sharp(data)
    .resize(box.w, box.h, { fit: "inside", kernel: "lanczos3" })
    .sharpen(upscale ? { sigma: 0.9 } : { sigma: 0.5 })
    .ensureAlpha()
    .png()
    .toBuffer({ resolveWithObject: true });
  const pw = sized.info.width, ph = sized.info.height;
  const poster = await sharp(sized.data)
    .composite([{ input: Buffer.from(`<svg width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`), blend: "dest-in" }])
    .png()
    .toBuffer({ resolveWithObject: true });
  // Позиция по фактическому размеру после resize (fit inside мог дать на пиксель меньше).
  const left = Math.round((plan.w - poster.info.width) / 2);
  const top = Math.round((plan.h - poster.info.height) / 2);
  const { dominant } = await sharp(data).stats();
  const c = frameColors(dominant);
  const bg = `<svg width="${plan.w}" height="${plan.h}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${c.top}"/><stop offset="1" stop-color="${c.bottom}"/></linearGradient>
      <radialGradient id="v" cx="0.5" cy="0.45" r="0.8"><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.32"/></radialGradient>
      <filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${Math.round(plan.h * 0.022)}"/></filter>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <rect width="100%" height="100%" fill="url(#v)"/>
    <rect x="${left}" y="${top + Math.round(plan.h * 0.012)}" width="${poster.info.width}" height="${poster.info.height}" rx="${radius}" fill="#000" fill-opacity="0.42" filter="url(#s)"/>
  </svg>`;
  return sharp(Buffer.from(bg))
    .composite([{ input: poster.data, left, top }])
    .webp({ quality: 84, effort: 5 })
    .toBuffer();
}
