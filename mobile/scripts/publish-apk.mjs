// Выкладка APK для обновления «по воздуху» вне Google Play: файл и latest.json — в публичное хранилище Supabase app-releases.
// Запуск из mobile/: node scripts/publish-apk.mjs <путь к apk> "Что нового: …"
// Ключ service role берётся из ../.env.local и никуда не печатается.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { createClient } = require("@supabase/supabase-js");
const env = Object.fromEntries(readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const app = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo;
const [apkPath, notes = ""] = process.argv.slice(2);
if (!apkPath) { console.error("usage: node scripts/publish-apk.mjs <apk> [notes]"); process.exit(1); }

const BUCKET = "app-releases";
// Предел Supabase на файл (на бесплатном тарифе — 50 МБ): лимит корзины выше него не создаётся (413).
const MAX_BYTES = 50_000_000;
if (statSync(apkPath).size > MAX_BYTES) { console.error(`APK больше ${MAX_BYTES / 1e6} МБ — Supabase его не примет; соберите только arm64-v8a или уменьшите ресурсы.`); process.exit(1); }
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: buckets } = await db.storage.listBuckets();
if (!buckets?.some((b) => b.name === BUCKET)) {
  const { error } = await db.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ["application/vnd.android.package-archive", "application/json"] });
  if (error) throw error;
  console.log("bucket created");
}
const bytes = readFileSync(apkPath);
const name = `unihelper-${app.version}.apk`;
const up = await db.storage.from(BUCKET).upload(name, bytes, { contentType: "application/vnd.android.package-archive", upsert: true, cacheControl: "3600" });
if (up.error) throw up.error;
const url = db.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
const latest = {
  version: app.version, versionCode: app.android.versionCode, url, notes,
  size: statSync(apkPath).size, sha256: createHash("sha256").update(bytes).digest("hex"), publishedAt: new Date().toISOString(),
};
const lj = await db.storage.from(BUCKET).upload("latest.json", JSON.stringify(latest, null, 2), { contentType: "application/json", upsert: true, cacheControl: "60" });
if (lj.error) throw lj.error;
// Храним только две последние версии.
const { data: files } = await db.storage.from(BUCKET).list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
const old = (files ?? []).filter((f) => f.name.endsWith(".apk") && f.name !== name).slice(1).map((f) => f.name);
if (old.length) await db.storage.from(BUCKET).remove(old);
console.log("published", app.version, `(${app.android.versionCode})`, Math.round(latest.size / 1e6), "MB", old.length ? `removed ${old.length} old` : "");
