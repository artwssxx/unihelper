// Требования конкретных вузов (официальные страницы вуза или национального портала приёма, ссылка + дословная цитата).
// Формат и проверка — lib/uniRequirements.ts (reqProblems, тест lib/uniRequirements.test.ts); сверка цитат —
// node --max-http-header-size=65536 scripts/knowledge/verify.mjs data/knowledge/unis/*.json. Обновлять раз в сезон.
import type { UniReq } from "@/lib/uniRequirements";
import us from "./us.json";
import gb from "./gb.json";
import de from "./de.json";
import kr from "./kr.json";
import jp from "./jp.json";
import cn from "./cn.json";
import tr from "./tr.json";
import hu from "./hu.json";
import it from "./it.json";
import ae from "./ae.json";
import ca from "./ca.json";
import my from "./my.json";
import kz from "./kz.json";
import ru from "./ru.json";
import pl from "./pl.json";
import cz from "./cz.json";
import fr from "./fr.json";
import nl from "./nl.json";
import sg from "./sg.json";
import uz from "./uz.json";

export const UNI_REQ_FILES: Record<string, UniReq[]> = {
  US: us as UniReq[],
  GB: gb as UniReq[],
  DE: de as UniReq[],
  KR: kr as UniReq[],
  JP: jp as UniReq[],
  CN: cn as UniReq[],
  TR: tr as UniReq[],
  HU: hu as UniReq[],
  IT: it as UniReq[],
  AE: ae as UniReq[],
  CA: ca as UniReq[],
  MY: my as UniReq[],
  KZ: kz as UniReq[],
  RU: ru as UniReq[],
  PL: pl as UniReq[],
  CZ: cz as UniReq[],
  FR: fr as UniReq[],
  NL: nl as UniReq[],
  SG: sg as UniReq[],
  UZ: uz as UniReq[],
};

export const UNI_REQS: UniReq[] = Object.values(UNI_REQ_FILES).flat();
