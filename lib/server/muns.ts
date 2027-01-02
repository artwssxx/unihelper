import "server-only";
import { withPeople, type MunItem, type MunPersonRecord } from "@/lib/muns";
import { getContent } from "./contentStore";

/** MUNы для сайта, бота и Юни: пустые фото и «о человеке» у чеиров — из базы чеиров. */
export async function getMuns(): Promise<MunItem[]> {
  const [muns, people] = await Promise.all([getContent("muns"), getContent("munPeople").catch(() => [])]);
  return (muns as MunItem[]).map((m) => withPeople(m, people as MunPersonRecord[]));
}
