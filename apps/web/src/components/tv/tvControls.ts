import { createContext, type RefObject } from "react";
import { msg } from "gt-react";
import type { MessageResolver } from "../../i18n/messages";

export const tvKeys = {
  threads: "Space",
  actions: "X",
  previous: "[",
  next: "]",
  waiting: "W",
  newThread: "N",
  model: "M",
  prompt: "I",
  answer: "A",
  items: "Tab",
  diff: "D",
  host: "T",
  effort: "E",
  focus: "Z",
  notification: "R",
  usage: "U",
  gauges: "Shift+U",
  snooze: "L",
  settle: "S",
  pin: "P",
  git: "C",
  merge: "V",
  hub: "B",
  grouping: "G",
  fullscreen: "F",
  larger: "=",
  smaller: "-",
  hints: "H",
  keys: "K",
  exit: "Q",
  confirm: "Enter",
  back: "Escape",
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
};
export type TvAction = keyof typeof tvKeys;
export const tvActions = Object.keys(tvKeys) as TvAction[];
export const tvLabels = {
  threads: msg("Threads"),
  actions: msg("Actions"),
  previous: msg("Thread: Previous"),
  next: msg("Thread: Next"),
  waiting: msg("Waiting on you"),
  newThread: msg("New thread"),
  model: msg("Model"),
  prompt: msg("Prompt"),
  answer: msg("Asks you"),
  items: msg("On screen"),
  diff: msg("Diff"),
  host: msg("Machine"),
  effort: msg("Reasoning effort"),
  focus: msg("Focus mode"),
  notification: msg("Latest notification"),
  usage: msg("Usage"),
  gauges: msg("Usage limits"),
  snooze: msg("Snooze"),
  settle: msg("Settle"),
  pin: msg("Pin"),
  git: msg("Git actions"),
  merge: msg("Pull requests"),
  hub: msg("Back to the hub"),
  grouping: msg("Group by"),
  fullscreen: msg("Full screen"),
  larger: msg("Zoom in"),
  smaller: msg("Zoom out"),
  hints: msg("Show shortcuts"),
  keys: msg("Keyboard shortcuts"),
  exit: msg("Exit TV mode"),
  confirm: msg("Select"),
  back: msg("Back"),
  up: msg("Up"),
  down: msg("Down"),
  left: msg("Left"),
  right: msg("Right"),
};

export const tvNavigation = ["confirm", "back", "up", "down", "left", "right"] as const;

export function tvKey(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">,
) {
  if (
    ["Control", "Meta", "Alt", "Shift", "AltGraph", "Dead", "Unidentified", "Process"].includes(
      event.key,
    )
  )
    return null;
  const key =
    event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return [
    event.ctrlKey && "Ctrl",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
    event.metaKey && "Meta",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

export function tvBindings(saved: Readonly<Record<string, string>> | undefined) {
  const keys = { ...tvKeys };
  // A shortcut saved before a new default was added still owns its key.
  for (const action of tvActions) {
    const key = saved?.[action];
    if (!key || key === keys[action]) continue;
    const other = tvActions.find((id) => keys[id] === key);
    if (other) keys[other] = keys[action];
    keys[action] = key;
  }
  return keys;
}

// PadIO sends fixed keystrokes, so the default button follows the key when actions swap.
const padIoLabels: Record<string, string> = {
  Escape: "LT",
  Enter: "RT",
  "[": "LB",
  "]": "RB",
  N: "A",
  I: "B",
  Space: "X",
  X: "Y",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  A: "⌨ A",
  B: "⌨ B",
  Y: "⌨ Y",
};
export function tvLegend(
  keys: typeof tvKeys,
  legends: Readonly<Record<string, string>> | undefined,
  action: TvAction,
  resolve: MessageResolver,
) {
  const custom = legends?.[action]?.trim();
  if (custom) return custom;
  const key = keys[action];
  return key === "Z" ? `${resolve(msg("Hold"))} Y` : (padIoLabels[key] ?? key);
}

export interface TvChatControls {
  prompt: () => void;
  model: () => void;
  host: () => void;
  effort: () => void;
  diff: () => void;
  diffOpen: boolean;
}
export const TvControls = createContext<{
  zen: boolean;
  pickModel: string | null;
  setPickModel: (id: string | null) => void;
  chat: RefObject<TvChatControls | null>;
  file: RefObject<((delta: number) => void) | null>;
} | null>(null);

export function focusTvAnswer(root: HTMLElement | null, delta: number) {
  const buttons = Array.from(
    root?.querySelectorAll<HTMLElement>("[data-tv-answer]:not(:disabled)") ?? [],
  ).filter((button) => button.checkVisibility());
  const index = buttons.findIndex((button) => button === document.activeElement);
  const button = buttons[index < 0 ? 0 : (index + delta + buttons.length) % buttons.length];
  if (!button) return false;
  button.focus({ preventScroll: true });
  button.scrollIntoView({ block: "nearest" });
  return true;
}
