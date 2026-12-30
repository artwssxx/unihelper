// Штриховые иконки в стиле макетов (stroke 2, round caps).
import LogoMark from "@/components/brand/LogoMark";
import CoinMark from "@/components/coins/CoinMark";
type P = { size?: number; className?: string; color?: string };

const base = (size: number, color: string | undefined, className: string | undefined) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color ?? "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true,
});

// Логотип — лис в шапочке (components/brand/LogoMark.tsx); выше строки иконок, чтобы читался рисунок.
export const Logo = ({ size = 28, className }: P) => <LogoMark size={Math.round(size * 1.25)} className={className} />;
export const Home = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /></svg>
);
export const ListIcon = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
);
export const MapIcon = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></svg>
);
export const Timer = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
);
export const Calendar = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
);
export const Play = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="m10 9 5 3-5 3V9z" /></svg>
);
export const Spark = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></svg>
);
export const Pen = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>
);
export const Globe = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
);
export const User = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
);
export const Bell = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21a2 2 0 0 0 4 0" /></svg>
);
export const Flag = ({ size = 16, className, color = "#E8652B" }: P) => (
  <svg {...base(size, color, className)}><path d="M4 22V4M4 4h13l-2 4 2 4H4" /></svg>
);
export const Warn = ({ size = 16, className, color = "#B2461A" }: P) => (
  <svg {...base(size, color, className)}><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
);
export const Close = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M18 6 6 18M6 6l12 12" /></svg>
);
export const Check = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m5 12 5 5 9-10" /></svg>
);
export const Menu = ({ size = 20, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M3 6h18M3 12h18M3 18h18" /></svg>
);
export const Chart = ({ size = 22, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const Target = ({ size = 22, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></svg>
);
export const Card = ({ size = 22, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></svg>
);
export const Users = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.4c1.8.8 3 2.8 3 5.6" /></svg>
);
export const Chat = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>
);
export const Send = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M21 3 10 14" /><path d="m21 3-7 18-4-7-7-4z" /></svg>
);
export const Instagram = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" /></svg>
);
/** UniCoin — цветная монета (не штрих): та же, что на рендере. Цвет текста не наследует — монета всегда золотая. */
export const Coin = ({ size = 18, className }: P) => <CoinMark size={size} className={className} />;
export const Lock = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /><path d="M12 15v2" /></svg>
);
export const Flame = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.2 1.6.9 2.6 2 3.1-.6-3 0-6 1-8.5z" /></svg>
);
export const Book = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5" /><path d="M8 7h7M8 11h5" /></svg>
);
/** Внешняя ссылка (открывается в новой вкладке) — вместо символа «↗». */
export const Copy = ({ size = 16, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></svg>
);
/** Отметка «важно» (filled — отмечено). */
export const Star = ({ size = 18, className, color, filled }: P & { filled?: boolean }) => (
  <svg {...base(size, color, className)} fill={filled ? "currentColor" : "none"}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
);
/** Сохранить (закладка). */
export const Bookmark = ({ size = 18, className, color, filled }: P & { filled?: boolean }) => (
  <svg {...base(size, color, className)} fill={filled ? "currentColor" : "none"}><path d="M6 3h12v18l-6-4-6 4z" /></svg>
);
/** Заметки. */
export const Note = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M5 3h10l4 4v14H5z" /><path d="M15 3v4h4" /><path d="M8 12h8M8 16h5" /></svg>
);
/** Калькулятор. */
export const Calc = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="5" y="2.5" width="14" height="19" rx="2.5" /><path d="M8.5 7h7" /><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v3M8.5 18.5h.01M12 18.5h.01" /></svg>
);
/** Документ (PDF, регламент, оферта). */
export const FileDoc = ({ size = 16, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" /></svg>
);
export const External = ({ size = 16, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);
export const ChevronUp = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m6 15 6-6 6 6" /></svg>
);
export const ChevronDown = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m6 9 6 6 6-6" /></svg>
);
/** Колода карточек (флеш-карточки). */
export const Cards = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="7" y="4" width="13" height="16" rx="2" /><path d="M4 7v11a2 2 0 0 0 2 2" /></svg>
);
/** Переворот карточки. */
export const Flip = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></svg>
);
/** Микрофон (IELTS Speaking). */
export const Mic = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>
);
/** Сертификат. */
export const Award = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="9" r="6" /><path d="m8.5 14 -1.5 7 5-3 5 3-1.5-7" /></svg>
);
export const ChevronRight = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m9 6 6 6-6 6" /></svg>
);
export const ChevronLeft = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m15 6-6 6 6 6" /></svg>
);
export const ArrowRight = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ArrowLeft = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
);
export const Plus = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 5v14M5 12h14" /></svg>
);
export const Undo = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
);
export const Redo = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></svg>
);
export const Keyboard = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
);
export const Grid = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /><rect x="3" y="3" width="18" height="18" rx="2" /></svg>
);
export const Share = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
);
export const Mail = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
);
export const Shield = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z" /></svg>
);
export const QrIcon = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3M21 14v.01M14 21h3M21 18v3" /></svg>
);
export const Compare = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M8 3v18M16 3v18M3 8h5M16 8h5M3 16h5M16 16h5" /></svg>
);
export const Family = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="8" cy="7" r="3" /><circle cx="17" cy="9" r="2.2" /><path d="M2.5 20v-1.5A5.5 5.5 0 0 1 8 13a5.5 5.5 0 0 1 5.5 5.5V20M14 20v-1a4 4 0 0 1 7.5-1.9" /></svg>
);
export const Trash = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
);
export const Expand = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
);
export const Collapse = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /></svg>
);
export const Backspace = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M21 5H9l-6 7 6 7h12V5z" /><path d="m12 9 6 6M18 9l-6 6" /></svg>
);
/** Шапочка выпускника — вкладка «Вузы» в мини-приложении (как в приложении для телефона). */
export const Grad = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" /></svg>
);
/** Три точки — «Ещё». */
export const More = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>
);
/** Обновить / повторить — «Повторение ошибок». */
export const Refresh = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
);
/** Компас — «Профориентация». */
export const Compass = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5 5-2z" /></svg>
);
/** Добавить в друзья / «Друзья». */
export const UserPlus = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="10" cy="8" r="4" /><path d="M3 21c1.4-4 4.2-6 7-6 1.7 0 3.3.6 4.6 1.8" /><path d="M19 13v7M15.5 16.5h7" /></svg>
);
export const Clock = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const Help = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 4M12 17h.01" /></svg>
);
export const Minus = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M5 12h14" /></svg>
);
/** Наушники — IELTS Listening. */
export const Headphones = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="5" height="7" rx="2" /><rect x="16" y="14" width="5" height="7" rx="2" /></svg>
);
/** Пауза записи. */
export const Pause = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
);
/** Воспроизвести (треугольник без рамки) — плеер записи. */
export const PlayArrow = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M7 4.5v15l12-7.5-12-7.5z" /></svg>
);
/** Громкость. */
export const Volume = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" /></svg>
);
/** Назад на 10 секунд. */
export const Rewind = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M4 12a8 8 0 1 0 2.3-5.7" /><path d="M4 4v4.5h4.5" /><path d="M10 10v5M13 10h2.5v5H13z" /></svg>
);
/** Вперёд на 10 секунд. */
export const Forward = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v4.5h-4.5" /><path d="M8.5 10v5M11.5 10H14v5h-2.5z" /></svg>
);
/** Загрузить файл / фото. */
export const Upload = ({ size = 18, className, color }: P) => (
  <svg {...base(size, color, className)}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
);
