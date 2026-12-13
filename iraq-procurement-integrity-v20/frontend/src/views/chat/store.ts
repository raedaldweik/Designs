/**
 * The conversations. Kept for the length of the visit, outside React, so leaving Ask and coming back finds the
 * conversation where it was. A few earlier conversations are there from the start, answered, as the history a
 * senior analyst would have on a Wednesday morning.
 */
import { useSyncExternalStore } from 'react';
import { ANSWERS, askedIn, isArabic, type AnswerId, type Lang } from '../../data/answers';
import { BOOT, liveAssistant, stream } from '../../lib/api';
import { AR, L } from '../../lib/i18n';
import { fromAnswer, respond, type Reply } from './engine';
import { toReply, type ServerReply } from './live';

export type UserTurn = { k: string; role: 'user'; text: string; lang: Lang; id?: AnswerId };
export type BotTurn = { k: string; role: 'bot'; reply: Reply; lang: Lang; /** plays its steps once, when it is first shown */ fresh: boolean };
export type LiveStep = { agent: string; text: string; done: boolean };
/** an answer still being worked out by the model: its steps so far, and its text as it is written */
export type LiveTurn = { k: string; role: 'live'; lang: Lang; steps: LiveStep[]; text: string };
export type Turn = UserTurn | BotTurn | LiveTurn;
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

/** the earlier conversations in the history; with a live assistant the history starts empty and fills as questions are asked */
const SEED: Conversation[] = liveAssistant() ? [] : [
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

/** one id for this visit, so the backend keeps each conversation's history apart */
const VISIT = Math.random().toString(36).slice(2, 10);
/** a suggested question goes to the model too, unless the deployment asks for the prepared answers */
const goesLive = (id?: AnswerId) => liveAssistant() && !(id && BOOT?.assistant.prepared);
const waiting = (c: Conversation) => c.turns.some((t) => t.role === 'live');

/** adds the question to a conversation, or starts one, and answers it: live where a model is configured, here otherwise */
function put(cur: Conversation | null, text: string, id?: AnswerId, lang?: Lang, origin?: string) {
  const live = goesLive(id);
  let turns: Turn[];
  if (live) {
    const qLang: Lang = id ? (lang ?? askedIn(id)) : isArabic(text) ? 'ar' : 'en';
    turns = [
      { k: key(), role: 'user', text: id ? prepared(id).q[qLang] : text, lang: qLang },
      { k: key(), role: 'live', lang: qLang, steps: [], text: '' },
    ];
  } else turns = id ? askPrepared(id, true, lang) : askText(text, true);
  let convId: string;
  if (cur) {
    convId = cur.id;
    set({ ...state, convs: state.convs.map((c) => (c.id === cur.id ? { ...c, turns: [...c.turns, ...turns] } : c)) });
  } else {
    const conv: Conversation = { id: `c${++cid}`, title: id ? prepared(id).short : titleOf(turns), when: 'today', turns, origin };
    convId = conv.id;
    set({ convs: [conv, ...state.convs], active: conv.id });
  }
  if (live) run(convId, turns[1].k, (turns[0] as UserTurn).text, (turns[0] as UserTurn).lang, id);
}

/** asks the backend, and draws the answer as it arrives; if the model cannot be reached, the page answers itself */
function run(convId: string, k: string, text: string, lang: Lang, id?: AnswerId) {
  const edit = (fn: (t: LiveTurn) => Turn) =>
    set({ ...state, convs: state.convs.map((c) => (c.id !== convId ? c : { ...c, turns: c.turns.map((t) => (t.k === k && t.role === 'live' ? fn(t) : t)) })) });
  let settled = false;
  const here = () => {
    if (settled) return;
    settled = true;
    edit(() => ({ k, role: 'bot', reply: id ? fromAnswer(prepared(id), lang) : respond(text), lang, fresh: true }));
  };
  stream('/chat', { message: text, session_id: `${VISIT}-${convId}`, lang: AR ? 'ar' : 'en' }, (ev) => {
    if (settled) return;
    if (ev.type === 'step') {
      const s = ev as unknown as { status: 'call' | 'done'; agent: string; tool: string | null; detail: string; failed?: boolean };
      edit((t) => {
        const steps = [...t.steps];
        const open = steps.findIndex((x) => !x.done);
        if (s.status === 'call') steps.push({ agent: s.agent, text: s.detail, done: false });
        else if (open >= 0) {
          if (s.failed) steps.splice(open, 1);
          else steps[open] = { agent: s.agent, text: s.detail, done: true };
        } else steps.push({ agent: s.agent, text: s.detail, done: true });
        return { ...t, steps };
      });
    } else if (ev.type === 'delta') edit((t) => ({ ...t, text: t.text + String(ev.text ?? '') }));
    else if (ev.type === 'reset') edit((t) => ({ ...t, text: '' }));
    else if (ev.type === 'final') {
      settled = true;
      const out = (ev.lang === 'ar' ? 'ar' : 'en') as Lang;
      edit(() => ({ k, role: 'bot', reply: toReply(ev.reply as ServerReply, out), lang: out, fresh: false }));
    } else if (ev.type === 'error') here();
  })
    .catch(() => {})
    .finally(here);
}

/** ask in the open conversation, or start one */
export function ask(text: string, id?: AnswerId, lang?: Lang) {
  const cur = state.convs.find((c) => c.id === state.active) ?? null;
  if (cur && waiting(cur)) return;
  put(cur, text, id, lang);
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
  put(null, text, id, lang, origin);
}
const played = new Set<string>();

/** a reply has played once: it is shown whole from now on */
export function settle(k: string) {
  if (!state.convs.some((c) => c.turns.some((t) => t.k === k && t.role === 'bot' && t.fresh))) return;
  state = { ...state, convs: state.convs.map((c) => ({ ...c, turns: c.turns.map((t) => (t.k === k && t.role === 'bot' ? { ...t, fresh: false } : t)) })) };
  // no re-render is needed: the message already shows the whole reply
}
