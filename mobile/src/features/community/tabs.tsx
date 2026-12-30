import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { POST_KINDS, type Org, type Post, type PostKind } from "@/lib/community";
import { withoutBlockedPeople, withoutBlockedPosts, majorLabel } from "@/lib/communityView";
import { MAJORS } from "@/lib/profileConst";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Press } from "~/ui/Press";
import { Txt } from "~/ui/Txt";
import { C, errText, type DirPage, type DirPerson, type Person } from "./api";
import { FriendButton } from "~/features/friends/FriendButton";
import { ChatItem, KIND_GLYPH, MoreBtn, OrgCard, PersonCard, PostCard } from "./cards";
import { go } from "./format";
import { Glyph } from "./glyphs";
import { Avatar, Btn, CardSkeletons, EmptyState, Meta, Note, Panel, Pills } from "./kit";
import { openDirect, paths } from "./nav";
import { usePostActions } from "./postActions";
import { useSafety } from "./safety";
import { ActionSheet } from "./sheets";
import { rememberPosts, rememberProfiles, useCommunity, useRefresher } from "./store";

// Вкладки комьюнити: проекты и вопросы, люди, организации, мои чаты (как /community и /community/chats на сайте).

type Kind = PostKind | "all";

/** Нужна карточка участника (сервер ответил no_profile) — предложить создать. */
export function needCardAlert(message?: string) {
  Alert.alert(tr("Нужна карточка участника"), tr(message ?? "Сначала заполни карточку участника — так другие поймут, кто пишет."), [
    { text: tr("Позже"), style: "cancel" },
    { text: tr("Заполнить"), onPress: () => go(paths.card()) },
  ]);
}

export function PostsTab({ hasCard }: { hasCard: boolean }) {
  const c = useCommunity();
  const [kind, setKind] = useState<Kind>("all");
  const [items, setItems] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const req = useRef(0);

  const load = useCallback(async () => {
    const n = ++req.current; // быстро переключили тип — ответ на старый запрос не нужен
    const r = await C.posts(kind === "all" ? undefined : kind);
    if (n !== req.current) return;
    if (r.ok) { setItems(r.data.items); setErr(null); rememberPosts(r.data.items); }
    else { setItems((prev) => prev ?? []); setErr(errText(r, "Не удалось загрузить публикации.")); }
  }, [kind]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useRefresher(load);
  const acts = usePostActions(load);

  const list = items ? withoutBlockedPosts(items, c.blocked) : null;
  const pickKind = (k: Kind) => { setKind(k); setItems(null); };

  return (
    <View style={{ gap: 14 }}>
      <Pills value={kind} onChange={pickKind} items={[{ key: "all" as Kind, label: "Все" }, ...POST_KINDS.map((k) => ({ key: k.id as Kind, label: k.label, glyph: KIND_GLYPH[k.id] }))]} />
      {hasCard ? (
        <Btn title="Новый проект или вопрос" glyph="plus" kind="ghost" onPress={() => go(paths.newPost(kind === "all" ? undefined : kind))} />
      ) : (
        <Note kind="plain" glyph="user">Чтобы публиковать и писать авторам, создай карточку участника выше.</Note>
      )}
      {err && <Note kind="bad">{err}</Note>}
      {list === null ? (
        <CardSkeletons n={3} />
      ) : list.length === 0 ? (
        <EmptyState
          glyph="rocket"
          title={kind === "all" ? "Пока пусто — начни первым" : "В этом разделе пока пусто"}
          text={hasCard ? "Опиши проект или задай вопрос — к тебе присоединятся." : "Посмотри, кто уже есть в комьюнити, и напиши им."}
          action={hasCard ? <Btn title="Новый проект или вопрос" glyph="plus" onPress={() => go(paths.newPost(kind === "all" ? undefined : kind))} /> : undefined}
        />
      ) : (
        list.map((p, i) => (
          <PostCard key={p.id} p={p} i={i} hasCard={hasCard} onOpen={() => go(paths.project(p.id))} onWrite={() => void acts.write(p)} onMore={() => acts.openMenu(p)} onToggle={() => void acts.toggle(p)} />
        ))
      )}
      {list && list.length > 0 && <Txt v="tiny" color="faint" style={{ textAlign: "center" }}>Удержи карточку — пожаловаться или заблокировать автора.</Txt>}
      {acts.sheets}
    </View>
  );
}

function SearchBar({ value, onChange, placeholder = "Навык, интерес или город: Python, MUN, Самарканд" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { t } = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: t.dark ? t.fill : t.surface, borderColor: t.line2 }]}>
      <Glyph name="search" size={18} color={t.faint} />
      <TextInput value={value} onChangeText={onChange} placeholder={tr(placeholder)} placeholderTextColor={t.faint}
        style={[styles.searchInput, { color: t.ink }]} returnKeyType="search" autoCorrect={false} maxLength={60} accessibilityLabel={tr("Поиск людей")} />
      {value ? (
        <Press onPress={() => onChange("")} haptic="select" accessibilityLabel="Очистить" hitSlop={8}><Glyph name="close" size={16} color={t.faint} /></Press>
      ) : null}
    </View>
  );
}

export function PeopleTab({ hasCard }: { hasCard: boolean }) {
  const c = useCommunity();
  const safety = useSafety();
  const [q, setQ] = useState("");
  const [major, setMajor] = useState("");
  const [items, setItems] = useState<Person[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState<Person | null>(null);
  const [nonce, setNonce] = useState(0);
  useRefresher(() => setNonce((n) => n + 1));

  useEffect(() => {
    let off = false;
    const tm = setTimeout(async () => {
      const r = await C.people(q.trim(), major);
      if (off) return;
      if (r.ok) { setItems(r.data.items); setErr(null); rememberProfiles(r.data.items); }
      else { setItems((prev) => prev ?? []); setErr(errText(r, "Не удалось загрузить участников.")); }
    }, 250);
    return () => { off = true; clearTimeout(tm); };
  }, [q, major, nonce]);

  const list = items ? withoutBlockedPeople(items, c.blocked) : null;
  async function write(p: Person) {
    if (!hasCard) return needCardAlert();
    const e = await openDirect(p.userId, p.name);
    if (e) Alert.alert(tr("Чат не открылся"), tr(e));
  }

  return (
    <View style={{ gap: 14 }}>
      <SearchBar value={q} onChange={setQ} />
      <Pills value={major} onChange={setMajor} items={[{ key: "", label: "Любое направление" }, ...MAJORS.map((m) => ({ key: m as string, label: majorLabel(m) ?? m }))]} />
      {err && <Note kind="bad">{err}</Note>}
      {list === null ? (
        <CardSkeletons n={3} avatar />
      ) : list.length === 0 ? (
        <EmptyState glyph="people" title="Никого не нашли" text="Попробуй другое слово или любое направление."
          action={q || major ? <Btn title="Сбросить поиск" kind="ghost" onPress={() => { setQ(""); setMajor(""); }} /> : undefined} />
      ) : (
        list.map((p, i) => (
          <PersonCard key={p.userId} p={p} i={i} onOpen={() => go(paths.member(p.userId))} onWrite={() => void write(p)} onMore={() => setMenu(p)} />
        ))
      )}
      <ActionSheet open={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.name} titleUser actions={menu ? [
        { label: "Открыть карточку", glyph: "user", onPress: () => go(paths.member(menu.userId)) },
        { label: "Пожаловаться", glyph: "flag", danger: true, onPress: () => safety.report({ type: "profile", id: menu.userId, blockable: { userId: menu.userId, name: menu.name } }) },
        { label: "Заблокировать", glyph: "ban", danger: true, hint: "Вы перестанете видеть друг друга", onPress: () => safety.block(menu.userId, menu.name) },
      ] : []} />
      {safety.sheet}
    </View>
  );
}

export function OrgsTab({ hasCard }: { hasCard: boolean }) {
  const [items, setItems] = useState<Org[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await C.orgs();
    if (r.ok) { setItems(r.data.items); setErr(null); }
    else { setItems((prev) => prev ?? []); setErr(errText(r, "Не удалось загрузить организации.")); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useRefresher(load);

  return (
    <View style={{ gap: 14 }}>
      <Txt v="small" color="muted">Клубы, олимпиадные команды, волонтёрские и медиа-проекты. У каждой — общий чат участников.</Txt>
      {hasCard && <Btn title="Создать организацию" glyph="plus" kind="ghost" onPress={() => go(paths.newOrg())} />}
      {err && <Note kind="bad">{err}</Note>}
      {items === null ? (
        <CardSkeletons n={3} avatar />
      ) : items.length === 0 ? (
        <EmptyState glyph="people" title="Организаций пока нет"
          text={hasCard ? "Создай первую — например, клуб своей школы." : "Создай карточку участника выше — и сможешь открыть клуб своей школы."}
          action={hasCard ? <Btn title="Создать организацию" glyph="plus" onPress={() => go(paths.newOrg())} /> : undefined} />
      ) : (
        items.map((o, i) => <OrgCard key={o.id} o={o} i={i} onOpen={() => go(paths.org(o.id))} />)
      )}
    </View>
  );
}

export function ChatsTab({ onPeople }: { onPeople: () => void }) {
  const c = useCommunity();
  return (
    <View style={{ gap: 10 }}>
      {c.chats === null ? (
        <CardSkeletons n={4} avatar />
      ) : c.chats.length === 0 ? (
        <EmptyState glyph="chat" title="Чатов пока нет" text="Напиши автору проекта или участнику из раздела «Люди», или вступи в организацию."
          action={<Btn title="Найти людей и проекты" glyph="people" onPress={onPeople} />} />
      ) : (
        <Animated.View entering={FadeIn.duration(300)} style={{ gap: 10 }}>
          {c.chats.map((ch, i) => (
            <ChatItem key={ch.id} c={ch} i={i} onOpen={() => go(paths.chat(ch.id, { title: ch.title, kind: ch.kind, peer: ch.peerId ?? undefined }))} />
          ))}
          <Txt v="tiny" color="faint" style={{ textAlign: "center", marginTop: 4 }}>Новые сообщения подгружаются сами, пока раздел открыт.</Txt>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50 },
  searchInput: { flex: 1, fontFamily: FONT.regular, fontSize: 15, paddingVertical: 10 },
});

/** Все участники: по умолчанию в списке каждый ученик с анкетой (можно скрыться); отсюда — заявки в друзья. */
export function AllTab() {
  const safety = useSafety();
  const c = useCommunity();
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState<string>("");
  const [page, setPage] = useState<DirPage | null>(null);
  const [items, setItems] = useState<DirPerson[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState<DirPerson | null>(null);
  const [nonce, setNonce] = useState(0);
  useRefresher(() => setNonce((n) => n + 1));

  useEffect(() => {
    let off = false;
    const tm = setTimeout(async () => {
      const r = await C.directory(q.trim(), grade ? Number(grade) : null, 1);
      if (off) return;
      if (r.ok) { setPage(r.data); setItems(r.data.items); setErr(null); }
      else { setItems((prev) => prev ?? []); setErr(errText(r, "Не удалось загрузить участников.")); }
    }, 250);
    return () => { off = true; clearTimeout(tm); };
  }, [q, grade, nonce]);

  async function loadMore() {
    if (!page || more || page.page >= page.pages) return;
    setMore(true);
    const r = await C.directory(q.trim(), grade ? Number(grade) : null, page.page + 1);
    setMore(false);
    if (r.ok) { setPage(r.data); setItems((prev) => [...(prev ?? []), ...r.data.items.filter((x) => !(prev ?? []).some((y) => y.userId === x.userId))]); }
  }
  async function toggleHidden() {
    if (!page || saving) return;
    setSaving(true);
    const r = await C.setDirectoryHidden(!page.hidden);
    setSaving(false);
    if (r.ok) setPage({ ...page, hidden: r.data.hidden });
    else Alert.alert(tr("Не получилось"), tr(errText(r)));
  }

  const list = items ? items.filter((p) => !c.blocked.includes(p.userId)) : null;
  const grades: { key: string; label: string }[] = [{ key: "", label: "Любой класс" }, ...[8, 9, 10, 11].map((g) => ({ key: String(g), label: `${g} класс` })), { key: "12", label: "1 курс" }, { key: "13", label: "2 курс" }];
  return (
    <View style={{ gap: 14 }}>
      {page && (
        <Note kind="plain" action={<Btn small kind="ghost" title={page.hidden ? "Показывать меня" : "Скрыть меня"} loading={saving} onPress={() => void toggleHidden()} />}>
          {page.hidden ? "Ты скрыт(а) из списка — тебя не видно другим участникам." : "Ты в списке: другие видят имя, класс, город, направление и аватар. Контакты не показываются."}
        </Note>
      )}
      <SearchBar value={q} onChange={setQ} placeholder="Имя или город" />
      <Pills value={grade} onChange={setGrade} items={grades} />
      {err && <Note kind="bad">{err}</Note>}
      {list === null ? (
        <CardSkeletons n={4} avatar />
      ) : list.length === 0 ? (
        <EmptyState glyph="people" title="Никого не нашли" text="Попробуй другое имя, город или любой класс."
          action={q || grade ? <Btn title="Сбросить поиск" kind="ghost" onPress={() => { setQ(""); setGrade(""); }} /> : undefined} />
      ) : (
        <>
          {page && <Txt v="tiny" color="faint">{`Участников: ${page.total}`}</Txt>}
          {list.map((p, i) => (
            <Panel key={p.userId} delay={Math.min(i, 8) * 40} style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar name={p.name} id={p.userId} avatar={p.avatar} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="title" numberOfLines={1} noTranslate>{p.name}</Txt>
                  <Meta p={p} />
                </View>
                <MoreBtn onPress={() => setMenu(p)} />
              </View>
              <FriendButton userId={p.userId} hasCard />
            </Panel>
          ))}
          {page && page.page < page.pages && <Btn kind="ghost" title="Показать ещё" loading={more} onPress={() => void loadMore()} />}
        </>
      )}
      <ActionSheet open={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.name} titleUser actions={menu ? [
        { label: "Пожаловаться", glyph: "flag", danger: true, onPress: () => safety.report({ type: "profile", id: menu.userId, blockable: { userId: menu.userId, name: menu.name } }) },
        { label: "Заблокировать", glyph: "ban", danger: true, hint: "Вы перестанете видеть друг друга", onPress: () => safety.block(menu.userId, menu.name) },
      ] : []} />
      {safety.sheet}
    </View>
  );
}
