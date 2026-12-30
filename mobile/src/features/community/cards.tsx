import { StyleSheet, View } from "react-native";
import { ORG_KINDS, POST_KINDS, type ChatSummary, type Org, type Post, type PostKind } from "@/lib/community";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import type { Person } from "./api";
import { chatTime, plural, timeAgo } from "./format";
import { Glyph, type GlyphName } from "./glyphs";
import { Avatar, Btn, Chips, Meta, Panel, Tag } from "./kit";

// Карточки ленты: проект или вопрос, участник, организация, чат.

export const KIND_GLYPH: Record<PostKind, GlyphName> = { team: "rocket", study: "book", question: "question" };
export const kindLabel = (k: PostKind) => POST_KINDS.find((x) => x.id === k)?.label ?? "";
export const orgKindLabel = (k: Org["kind"]) => ORG_KINDS.find((x) => x.id === k)?.label ?? "";

export function MoreBtn({ onPress, label = "Ещё" }: { onPress: () => void; label?: string }) {
  const { t } = useTheme();
  return (
    <Press onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={[styles.more, { borderColor: t.line2 }]}>
      <Glyph name="more" size={18} color={t.muted} width={2.4} />
    </Press>
  );
}

export function PostCard({ p, i, hasCard, onOpen, onWrite, onMore, onToggle }: {
  p: Post; i: number; hasCard: boolean; onOpen: () => void; onWrite: () => void; onMore: () => void; onToggle: () => void;
}) {
  const { t } = useTheme();
  const closed = p.status === "closed";
  return (
    <Panel delay={i * 60} onPress={onOpen} onLongPress={onMore} label={p.title} style={closed && { opacity: 0.72 }}>
      <View style={styles.row}>
        <Tag text={kindLabel(p.kind)} glyph={KIND_GLYPH[p.kind]} fg={t.accent} bg={t.infoBg} />
        {closed && <Tag text="набор закрыт" fg={t.muted} bg={t.fill} />}
        {p.mine && !closed && <Tag text="мой проект" fg={t.good} bg={t.goodBg} />}
        <View style={{ flex: 1 }} />
        <Txt v="tiny" color="faint">{timeAgo(p.createdAt)}</Txt>
      </View>
      <View style={{ gap: 5 }}>
        <Txt v="h3" noTranslate numberOfLines={2}>{p.title}</Txt>
        <Txt v="small" color="muted" noTranslate numberOfLines={3}>{p.body}</Txt>
      </View>
      {p.roles.length > 0 && (
        <View style={{ gap: 7 }}>
          <Txt v="eyebrow" style={{ fontSize: 10.5 }}>Ищем</Txt>
          <Chips items={p.roles} tone="accent" />
        </View>
      )}
      <View style={[styles.foot, { borderTopColor: t.line }]}>
        {p.author ? <Avatar name={p.author.name} id={p.author.userId} avatar={p.author.avatar} size={34} /> : <Avatar name="U" size={34} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="small" numberOfLines={1} noTranslate={Boolean(p.author)}>{p.author?.name ?? "Участник"}</Txt>
          {p.author && <Meta p={p.author} />}
        </View>
        {p.mine ? (
          <Btn small kind="soft" title={closed ? "Открыть снова" : "Закрыть набор"} onPress={onToggle} />
        ) : hasCard && p.author && !closed ? (
          <Btn small title="Написать" glyph="chat" onPress={onWrite} />
        ) : null}
        <MoreBtn onPress={onMore} />
      </View>
    </Panel>
  );
}

export function PersonCard({ p, i, onOpen, onWrite, onMore }: { p: Person; i: number; onOpen: () => void; onWrite: () => void; onMore: () => void }) {
  const { t } = useTheme();
  return (
    <Panel delay={i * 60} onPress={onOpen} onLongPress={p.me ? undefined : onMore} label={p.name}>
      <View style={styles.row}>
        <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={styles.row}>
            <Txt v="title" numberOfLines={1} noTranslate style={{ flexShrink: 1 }}>{p.name}</Txt>
            {p.me && <Tag text="это ты" fg={t.good} bg={t.goodBg} />}
          </View>
          <Meta p={p} />
        </View>
      </View>
      {p.lookingFor ? (
        <View style={[styles.looking, { backgroundColor: t.fill }]}>
          <Glyph name="search" size={14} color={t.accent} width={2.3} />
          <Txt v="small" style={{ flex: 1 }} numberOfLines={2}>
            <Txt v="small" color="accent">Ищет: </Txt>
            <Txt v="small" noTranslate>{p.lookingFor}</Txt>
          </Txt>
        </View>
      ) : null}
      {p.bio ? <Txt v="small" color="muted" noTranslate numberOfLines={3}>{p.bio}</Txt> : null}
      <Chips items={p.skills.slice(0, 8)} />
      {!p.me && (
        <View style={[styles.foot, { borderTopColor: t.line }]}>
          <Btn small title="Написать" glyph="chat" onPress={onWrite} style={{ flex: 1 }} />
          <MoreBtn onPress={onMore} />
        </View>
      )}
    </Panel>
  );
}

export function OrgCard({ o, i, onOpen }: { o: Org; i: number; onOpen: () => void }) {
  const { t } = useTheme();
  return (
    <Panel delay={i * 60} onPress={onOpen} label={o.name}>
      <View style={styles.row}>
        <Avatar name={o.name} id={o.id} size={48} org />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Txt v="title" noTranslate numberOfLines={2}>{o.name}</Txt>
          <Txt v="tiny" color="faint">{orgKindLabel(o.kind)}</Txt>
        </View>
        <Glyph name="chevron" size={18} color={t.faint} />
      </View>
      {(o.verified || o.isMember) && (
        <View style={styles.row}>
          {o.verified && <Tag text="проверена" glyph="verified" fg={t.good} bg={t.goodBg} />}
          {o.isOwner ? <Tag text="ты создатель" fg={t.accent} bg={t.infoBg} /> : o.isMember ? <Tag text="ты участник" fg={t.accent} bg={t.infoBg} /> : null}
        </View>
      )}
      <Txt v="small" color="muted" noTranslate numberOfLines={3}>{o.description}</Txt>
      <View style={styles.row}>
        {o.city ? <><Glyph name="pin" size={14} color={t.faint} /><Txt v="tiny" color="faint" noTranslate>{o.city}</Txt><Txt v="tiny" color="faint"> · </Txt></> : null}
        <Glyph name="people" size={14} color={t.faint} />
        <Txt v="tiny" color="faint">{`${o.members} ${plural(o.members, ["участник", "участника", "участников"])}`}</Txt>
      </View>
    </Panel>
  );
}

export function ChatItem({ c, i, onOpen }: { c: ChatSummary; i: number; onOpen: () => void }) {
  const { t } = useTheme();
  const unread = c.unread > 0;
  return (
    <Panel delay={i * 50} onPress={onOpen} label={c.title} style={styles.chat}>
      <Avatar name={c.title} id={c.peerId ?? c.id} size={50} org={c.kind === "org"} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={styles.row}>
          <Txt v="title" noTranslate numberOfLines={1} style={{ flex: 1 }}>{c.title}</Txt>
          <Txt v="tiny" style={{ color: unread ? t.acc : t.faint }}>{chatTime(c.lastMessageAt)}</Txt>
        </View>
        <View style={styles.row}>
          {c.lastMessage ? (
            <Txt v="small" noTranslate numberOfLines={1} style={{ flex: 1, color: unread ? t.ink : t.muted }}>{c.lastMessage}</Txt>
          ) : (
            <Txt v="small" color="faint" numberOfLines={1} style={{ flex: 1 }}>{c.kind === "org" ? "Общий чат организации" : "Нет сообщений"}</Txt>
          )}
          {unread && <View style={[styles.unread, { backgroundColor: t.acc }]}><Txt v="tiny" color="white" style={{ fontFamily: FONT.heavy }}>{c.unread > 99 ? "99+" : c.unread}</Txt></View>}
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "nowrap" },
  foot: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, paddingTop: 12 },
  more: { width: 40, height: 40, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  looking: { flexDirection: "row", gap: 8, alignItems: "flex-start", borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9 },
  chat: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 13 },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
