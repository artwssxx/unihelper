import { router } from "expo-router";
import { View } from "react-native";
import type { FitResult, Program } from "@/lib/types";
import { countryName } from "@/lib/countries";
import { ADMISSION, FUNDING, admissionTone, fundingTone } from "~/lib/fit";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { Txt } from "./Txt";

export function ProgramRow({ program, fit }: { program: Program; fit: FitResult }) {
  const { t } = useTheme();
  const a = admissionTone(fit.admission.label, t), f = fundingTone(fit.funding.label, t);
  return (
    <Press onPress={() => router.push({ pathname: "/program/[id]", params: { id: program.id } })} scale={0.98}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="title" numberOfLines={2}>{program.university}</Txt>
          <Txt v="small" color="muted" numberOfLines={1}>{program.name} · {countryName(program.country) || program.country}</Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            <Chip text={`Поступление: ${ADMISSION[fit.admission.label]}`} fg={a.fg} bg={a.bg} />
            <Chip text={`Финансирование: ${FUNDING[fit.funding.label]}`} fg={f.fg} bg={f.bg} />
          </View>
        </View>
        <Icon name="chevron" size={20} color={t.faint} />
      </Card>
    </Press>
  );
}
