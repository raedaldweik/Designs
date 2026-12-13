/**
 * The conversations. Kept for the length of the visit, outside React, so leaving Ask and coming back finds the
 * conversation where it was. A few earlier conversations are there from the start, answered, as the history a
 * senior analyst would have on a Wednesday morning.
 */
import { useSyncExternalStore } from 'react';
import { ANSWERS, askedIn, isArabic, type AnswerId, type Lang } from '../../data/answers';
import { L } from '../../lib/i18n';
import { fromAnswer, respond, type Reply } from './engine';

export type UserTurn = { k: string; role: 'user'; text: string; lang: Lang; id?: AnswerId };
export type BotTurn = { k: string; role: 'bot'; reply: Reply; lang: Lang; /** plays its steps once, when it is first shown */ fresh: boolean };
export type Turn = UserTurn | BotTurn;
export type When = 'today' | 'yesterday' | 'week';
export type Conversation = { id: string; title: string; when: When; turns: Turn[]; /** the link that opened it, so the same link opens it again */ origin?: string };

let seq = 0;
const key = () => `k${++seq}`;

const prepared = (id: AnswerId) => ANSWERS.find((a) => a.id === id)!;
function exchange(text: string, lang: Lang, reply: Reply, fresh: boolean, id?: AnswerId): Turn[] {
  return [
    { k: key(), role: 'user', text, lang, id },
    { k: key(), role: 'bot', reply, lang, fresh },
  ];
}
function askPrepared(id: AnswerId, fresh: boolean, lang: Lang = askedIn(id)): Turn[] {
  const a = prepared(id);
  return exchange(a.q[lang], lang, fromAnswer(a, lang), fresh, id);
}
function askText(text: string, fresh: boolean): Turn[] {
  const lang: Lang = isArabic(text) ? 'ar' : 'en';
  return exchange(text, lang, respond(text), fresh);
}

/** a title for the history: a prepared answer's own short name, or the question cut to a few words */
function titleOf(turns: Turn[]): string {
  const u = turns.find((t): t is UserTurn => t.role === 'user');
  if (!u) return L('New chat', 'محادثة جديدة');
  if (u.id) return prepared(u.id).short;
  const words = u.text.replace(/[?؟.!]+$/, '').split(/\s+/);
  return words.length > 7 ? `${words.slice(0, 7).join(' ')}…` : words.join(' ');
}

const SEED: Conversation[] = [
  { id: 'c-imaging', title: prepared('imaging').short, when: 'today', turns: askPrepared('imaging', false), origin: 'q:imaging' },
  { id: 'c-paid', title: L('Share of the budget paid, by ministry', 'نسبة الصرف حسب الوزارة'), when: 'today', turns: askText(L('Chart the share of the budget paid by ministry', 'ارسم نسبة الصرف من الموازنة حسب الوزارة'), false) },
  { id: 'c-risk', title: L('Risk index, Health and Education', 'مؤشر المخاطر، الصحة والتربية'), when: 'yesterday', turns: askText(L('Risk index trend for Health and Education', 'اتجاه مؤشر المخاطر للصحة والتربية'), false) },
  { id: 'c-yearend', title: prepared('yearend').short, when: 'week', turns: askPrepared('yearend', false) },
  { id: 'c-suppliers', title: prepared('suppliers').short, when: 'week', turns: askPrepared('suppliers', false) },
];

type State = { convs: Conversation[]; active: string | null };
let state: State = { convs: SEED, active: null };
const subs = new Set<() => void>();
const set = (next: State) => {
  state = next;
  subs.forEach((f) => f());
};

export function useChats(): State {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

let cid = 0;
/** a new, empty conversation; it joins the history when its first question is asked */
export function newChat() {
  set({ ...state, active: null });
}
export function openChat(id: string) {
  set({ ...state, active: id });
}
export function deleteChat(id: string) {
  set({ convs: state.convs.filter((c) => c.id !== id), active: state.active === id ? null : state.active });
}

/** ask in the open conversation, or start one */
export function ask(text: string, id?: AnswerId, lang?: Lang) {
  const turns = id ? askPrepared(id, true, lang) : askText(text, true);
  const cur = state.convs.find((c) => c.id === state.active);
  if (cur) {
    set({ ...state, convs: state.convs.map((c) => (c.id === cur.id ? { ...c, turns: [...c.turns, ...turns] } : c)) });
    return;
  }
  const conv: Conversation = { id: `c${++cid}`, title: titleOf(turns), when: 'today', turns };
  set({ convs: [conv, ...state.convs], active: conv.id });
}

/**
 * A link from another page: "?q=imaging" asks a prepared question, "?t=…" asks what was typed on the Overview.
 * The same link opens the same conversation again rather than asking twice.
 */
export function openFromLink(origin: string, text: string, id?: AnswerId, lang?: Lang) {
  const had = state.convs.find((c) => c.origin === origin && c.turns.length);
  // the seeded T-1162 conversation plays its answer the first time a link opens it, as the tour does
  if (had) {
    if (had.id === 'c-imaging' && !played.has(had.id)) {
      played.add(had.id);
      set({ ...state, convs: state.convs.map((c) => (c.id === had.id ? { ...c, turns: askPrepared('imaging', true) } : c)), active: had.id });
    } else set({ ...state, active: had.id });
    return;
  }
  const turns = id ? askPrepared(id, true, lang) : askText(text, true);
  const conv: Conversation = { id: `c${++cid}`, title: titleOf(turns), when: 'today', turns, origin };
  set({ convs: [conv, ...state.convs], active: conv.id });
}
const played = new Set<string>();

/** a reply has played once: it is shown whole from now on */
export function settle(k: string) {
  if (!state.convs.some((c) => c.turns.some((t) => t.k === k && t.role === 'bot' && t.fresh))) return;
  state = { ...state, convs: state.convs.map((c) => ({ ...c, turns: c.turns.map((t) => (t.k === k && t.role === 'bot' ? { ...t, fresh: false } : t)) })) };
  // no re-render is needed: the message already shows the whole reply
}
