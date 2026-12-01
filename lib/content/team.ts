import type { z } from "zod";
import type { teamMemberSchema } from "./schemas";

// Команда UniHelper для страницы /team. Участников добавляют в админке («Команда»): имена, фото и тексты
// присылает команда, в коде никого не выдумываем.
export type TeamMember = z.infer<typeof teamMemberSchema>;
export const TEAM: TeamMember[] = [];
