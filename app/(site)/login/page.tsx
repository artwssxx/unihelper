import LoginCard from "@/components/auth/LoginCard";
import { SiteFooter, SiteHeaderSimple } from "@/components/site/SiteChrome";

export const metadata = { title: "Вход · UniHelper" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeaderSimple home />
      <main className="flex flex-1 items-start justify-center px-4 pb-6 pt-2 sm:items-center sm:py-8">
        <LoginCard next={safe} />
      </main>
      <SiteFooter short />
    </div>
  );
}
