import * as I from "@/components/icons";
import type { TgIcon as Key } from "@/lib/tgShell";

// Иконки разделов мини-приложения: ключи из lib/tgShell.ts → штриховые иконки сайта.
const MAP: Record<Key, (p: { size?: number; className?: string }) => React.ReactNode> = {
  timer: I.Timer, spark: I.Spark, book: I.Book, cards: I.Cards, mic: I.Mic, pen: I.Pen, refresh: I.Refresh, note: I.Note,
  map: I.MapIcon, grad: I.Grad, target: I.Target, chart: I.Chart, globe: I.Globe, check: I.Check, calendar: I.Calendar,
  users: I.Users, bell: I.Bell, user: I.User, coin: I.Coin, card: I.Card, family: I.Family,
  compass: I.Compass,
  chat: I.Chat,
  friends: I.UserPlus,
  clock: I.Clock, help: I.Help,
};

export default function TgIcon({ name, size = 20, className }: { name: Key; size?: number; className?: string }) {
  const Icon = MAP[name];
  return <Icon size={size} className={className} />;
}
