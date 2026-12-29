import { NextResponse } from "next/server";

// Android App Links: ссылки на ивенты (/e/<id>) открываются сразу в приложении UniHelper, если оно установлено.
// Отпечатки ключа подписи APK — через ANDROID_CERT_SHA256 (через запятую); по умолчанию — нынешняя тестовая подпись.
// Когда появится ключ для Google Play, добавить его отпечаток (Play App Signing — отпечаток из консоли Play).
const DEFAULT_SHA256 = "FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C";

export const dynamic = "force-static";

export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 || DEFAULT_SHA256).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  return NextResponse.json(
    [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "net.unihelper.app", sha256_cert_fingerprints: prints } }],
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
