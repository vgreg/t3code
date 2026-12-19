import {
  GitBranchIcon,
  CpuIcon,
  ClockIcon,
  MaximizeIcon,
  MinimizeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  MonitorIcon,
  LayersIcon,
  PlusIcon,
  EllipsisIcon,
  GaugeIcon,
  BellIcon,
  Gamepad2Icon,
} from "lucide-react";
import { T, msg, useGT, useMessages } from "gt-react";
import type { MessageResolver } from "../../i18n/messages";
import {
  scopeProjectRef,
  scopeThreadRef,
  scopedProjectKey,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { AuthOrchestrationOperateScope } from "@t3tools/contracts";
import { canSnooze } from "@t3tools/client-runtime/state/thread-settled";
import { useEnvironmentScope } from "../../state/session";
import { useUiStateStore } from "../../uiStateStore";
import { TvSwitcher, statusLabels } from "./TvSwitcher";
import { TvActions, TvSnooze } from "./TvActions";
import { useTvNotice } from "./useTvNotice";
import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useThreadActions } from "../../hooks/useThreadActions";
import { useThreadRouteTarget } from "../../hooks/useThreadRouteTarget";
import { isEditableFocused } from "../../lib/editableFocus";
import { registerCommands } from "../../shortcuts/dispatcher";
import { useEnvironments } from "../../state/environments";
import { useProjects, usePaletteThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import {
  setTvModeEnabled,
  stepTvScale,
  toggleFullscreen,
  toggleTvGrouping,
  toggleTvHints,
  toggleTvUsage,
  useTvMode,
} from "../../tvMode";
import { ProjectFavicon } from "../ProjectFavicon";
import { sortScopedProjectsForSidebar } from "../Sidebar.logic";
import { isAppModalPage } from "../sidebar/mainAppLocation";
import { Kbd } from "../ui/kbd";
import { stackedThreadToast, toastManager } from "../ui/toast";
import {
  buildTvHub,
  buildTvStatusHub,
  resolveTvFocus,
  selectTvThreads,
  stepTvIndex,
  TV_NEW_THREAD_TILE,
  tvArrivals,
  visibleTvSlots,
  tvThreadProjectKey,
  tvThreadStatus,
  tvThreadTileKey,
  type TvHubGroup,
  tvQueues,
} from "./tvHub.logic";
import { TvItemBody, TvItemRail } from "./TvItems";
import { useTvPreview, findScrollable, TvPreviewControls } from "./TvPreview";
import { TvUsageHud } from "./TvUsageHud";
import { TvWindow } from "./TvWindow";
import { isModelPickerOpen } from "../../modelPickerVisibility";
import { useComposerDraftStore } from "../../composerDraftStore";
import { TvBindings, TvLauncher } from "./TvDialogs";
import {
  TvControls,
  tvActions,
  tvLabels,
  tvKey,
  tvKeys,
  tvBindings,
  tvLegend,
  tvNavigation,
  focusTvAnswer,
  type TvAction,
  type TvChatControls,
} from "./tvControls";
import "./tv.css";

const dockIcons: Partial<Record<TvAction, typeof LayersIcon>> = {
  previous: ChevronLeftIcon,
  next: ChevronRightIcon,
  keys: Gamepad2Icon,
  fullscreen: MaximizeIcon,
  focus: MaximizeIcon,
  threads: LayersIcon,
  newThread: PlusIcon,
  actions: EllipsisIcon,
};
const iconOnly = new Set<TvAction>(["previous", "next", "keys", "fullscreen", "focus"]);

const translatedKeys = new WeakSet<KeyboardEvent>();
const TV_HUB_PATH = "/tv";
const RING_RADIUS_VW = 67;
// Far enough that the rings above and below the current one sit off screen.
const RING_ROW_GAP_VW = 72;
const WHEEL_STEP_MS = 180;
const OPEN_LAYER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

const TvUsage = lazy(async () => ({ default: (await import("../usage/UsagePage")).UsagePage }));
const TvSourceControl = lazy(() => import("./TvSourceControl"));
type TvDialog = "usage" | "launch" | "keys" | "threads" | "actions" | "snooze" | "git" | "merge";
interface HubState {
  readonly travel?: number;
  readonly groupKey: string | null;
  /** The focused tile of each ring, so returning to one lands where it was left. */
  readonly focus: Readonly<Record<string, string>>;
}

/** A card playing out an action: `hop` stays in its ring, `lift` and `drop` leave it. */
interface CardFx {
  readonly key: string;
  readonly kind: "hop" | "lift" | "drop";
  readonly action: "pin" | "unpin" | "settle";
  readonly sent: boolean;
}

interface SeenThreads {
  readonly signature: string | null;
  readonly keys: ReadonlyArray<string> | null;
  /** Threads that appeared since the last change; their cards play an arrival. */
  readonly fresh: ReadonlyArray<string>;
}

function pageTitle(
  pathname: string,
  target: ReturnType<typeof useThreadRouteTarget>,
  thread: EnvironmentThreadShell | null,
  resolve: MessageResolver,
) {
  if (target?.kind === "draft") return resolve(msg("New thread"));
  if (target?.kind === "server") return thread?.title ?? resolve(msg("Thread"));
  if (pathname === "/usage") return resolve(msg("Usage"));
  if (pathname.startsWith("/settings")) return resolve(msg("Settings"));
  return null;
}

/**
 * The whole TV surface: the hub ring of threads, and the routed page (thread, draft, usage)
 * in a window in front of it. `children` is the normal app shell, so a thread renders exactly
 * as it does outside TV mode.
 */
export function TvShell({ children }: { readonly children: ReactNode }) {
  const gt = useGT();
  const resolve = useMessages();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const routeTarget = useThreadRouteTarget();
  const handleNewThread = useNewThreadHandler();
  const {
    hints = true,
    grouping: storedGrouping,
    shortcuts,
    legends,
    usageVisible = true,
  } = useTvMode();
  const keys = tvBindings(shortcuts);
  const legend = (action: TvAction) => tvLegend(keys, legends, action, resolve);
  const [zen, setZen] = useState(false);
  const [popup, setPopup] = useState<{ name: TvDialog; target: string | null } | null>(null);
  const chat = useRef<TvChatControls | null>(null);
  const [pickModel, setPickModel] = useState<string | null>(null);
  const file = useRef<((delta: number) => void) | null>(null);
  const draft = useComposerDraftStore((state) =>
    routeTarget?.kind === "draft" ? state.getDraftSession(routeTarget.draftId) : null,
  );
  const { pinThread, unpinThread, settleThread, unsettleThread, snoozeThread, unsnoozeThread } =
    useThreadActions();
  const shells = usePaletteThreadShells();
  const projects = useProjects();
  const { environments } = useEnvironments();
  const machines = new Map(environments.map((machine) => [machine.environmentId, machine.label]));
  const nowIso = `${useNowMinute()}:00.000Z`;
  const nowMs = Date.parse(nowIso);
  const [hubState, setHubState] = useState<HubState>({ groupKey: null, focus: {} });
  const [seen, setSeen] = useState<SeenThreads>({ signature: null, keys: null, fresh: [] });
  const [fx, setFx] = useState<CardFx | null>(null);
  const [swap, setSwap] = useState<{ count: number; direction: "next" | "prev" } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const wheelAt = useRef(0);
  // Thread navigation and closing app popups both try to focus the editor. Only an
  // explicit prompt action or a pointer in the chat should start typing in TV mode.
  const browsing = useRef(true);

  const threads = selectTvThreads(shells, nowIso);
  const visits = useUiStateStore((state) => state.threadLastVisitedAtById);
  const queues = tvQueues(shells, threads, nowIso, visits);
  const projectHub = buildTvHub(
    sortScopedProjectsForSidebar(
      projects.filter((project) => project.archivedAt == null),
      shells,
      "updated_at",
    ),
    threads,
  );
  const statusHub = buildTvStatusHub(threads, resolve);
  // With no live thread there is no status ring to show, so the projects stay up.
  const grouping = storedGrouping !== "project" && statusHub.length > 0 ? "status" : "project";
  const hub = grouping === "status" ? statusHub : projectHub;
  const projectByKey = new Map(
    projects.map((entry) => [
      scopedProjectKey(scopeProjectRef(entry.environmentId, entry.id)),
      entry,
    ]),
  );
  const projectOf = (thread: EnvironmentThreadShell) =>
    projectByKey.get(tvThreadProjectKey(thread)) ?? null;

  const threadKeys = threads.map(tvThreadTileKey);
  const signature = threadKeys.toSorted().join("\n");
  if (seen.signature !== signature) {
    setSeen({ signature, keys: threadKeys, fresh: tvArrivals(seen.keys, threadKeys) });
  }
  // A card that left its ring stays hidden until the thread's new state arrives.
  const fxThread =
    fx === null ? null : (threads.find((thread) => tvThreadTileKey(thread) === fx.key) ?? null);
  if (
    fx !== null &&
    (fxThread === null ||
      (fx.sent && fx.action !== "settle" && (fxThread.pinnedAt !== null) === (fx.action === "pin")))
  ) {
    setFx(null);
  }
  const onHub = pathname === TV_HUB_PATH;
  const routeThreadKey =
    routeTarget?.kind === "server" ? scopedThreadKey(routeTarget.threadRef) : null;
  const routeThread =
    routeThreadKey === null
      ? null
      : (shells.find((thread) => tvThreadTileKey(thread) === routeThreadKey) ?? null);

  const notice = useTvNotice(queues, routeThreadKey);
  // Settings and Usage open as the app's own dialogs, so the hub stays in view behind them.
  const ringInFront = onHub || isAppModalPage(pathname);
  const { activeRail, activeItem, itemRef, itemKey, closeItems, openLink, pickItem } = useTvPreview(
    routeThreadKey,
    pageRef,
  );
  const routeProject = routeThread
    ? projectOf(routeThread)
    : draft
      ? projectByKey.get(scopedProjectKey(scopeProjectRef(draft.environmentId, draft.projectId)))
      : null;
  const routeRoot = routeProject?.workspaceRoot ?? null;
  const itemThread =
    routeTarget?.kind === "server" && routeThread !== null && routeRoot !== null
      ? {
          environmentId: routeThread.environmentId,
          threadRef: routeTarget.threadRef,
          cwd: routeThread.worktreePath ?? routeRoot,
          workspaceRoot: routeThread.worktreePath ?? routeRoot,
        }
      : null;

  // The open thread is the hub's focus, however it was opened, so Back lands on its card.
  const routeGroup =
    routeThreadKey === null ? null : hub.find((entry) => entry.tiles.includes(routeThreadKey));
  if (
    routeGroup &&
    routeThreadKey !== null &&
    (hubState.groupKey !== routeGroup.key || hubState.focus[routeGroup.key] !== routeThreadKey)
  ) {
    setHubState({
      groupKey: routeGroup.key,
      focus: { ...hubState.focus, [routeGroup.key]: routeThreadKey },
    });
  }

  const groupIndex = Math.max(
    0,
    hub.findIndex((entry) => entry.key === hubState.groupKey),
  );
  const group: TvHubGroup | null = hub[groupIndex] ?? null;
  const tiles = group?.tiles ?? [];
  const focusOf = (entry: TvHubGroup) => resolveTvFocus(entry.tiles, hubState.focus[entry.key]);
  const focusIndex = group === null ? 0 : focusOf(group);
  const threadAt = (entry: TvHubGroup, index: number) =>
    entry.threads[index - (entry.ref ? 1 : 0)] ?? null;
  const focusedThread = group === null ? null : threadAt(group, focusIndex);
  // A new thread starts in the ring's project, or in the focused thread's on a status ring.
  const selected = onHub ? focusedThread : routeThread;
  const selectedKey = selected ? tvThreadTileKey(selected) : null;
  const dialog = popup?.name ?? null;
  const setDialog = (name: TvDialog | null) =>
    setPopup(name ? { name, target: selectedKey } : null);
  // A status change can move a different card under an open menu.
  if (
    popup &&
    popup.target !== selectedKey &&
    (dialog === "snooze" || dialog === "actions" || dialog === "git" || dialog === "merge")
  )
    setPopup(null);
  if (fx && !fx.sent && selectedKey !== fx.key) setFx(null);
  const canOperate = useEnvironmentScope(
    selected?.environmentId ?? null,
    AuthOrchestrationOperateScope,
  );
  const settled = !!selected && queues.settled.includes(selected);
  const snoozed = !!selected && queues.snoozed.includes(selected);
  const startRef =
    group?.ref ??
    (focusedThread === null
      ? null
      : scopeProjectRef(focusedThread.environmentId, focusedThread.projectId));

  const settleArrivals = () => {
    if (seen.fresh.length > 0) setSeen({ ...seen, fresh: [] });
  };
  const moveFocus = (delta: number) => {
    const tile = tiles[(focusIndex + delta + tiles.length) % tiles.length];
    if (group === null || tile === undefined || tiles.length < 2 || (fx && !fx.sent)) return;
    settleArrivals();
    setHubState({
      ...hubState,
      travel: (hubState.travel ?? 0) + delta,
      focus: { ...hubState.focus, [group.key]: tile },
    });
  };
  const moveGroup = (delta: number) => {
    if (fx && !fx.sent) return;
    const next = hub[stepTvIndex(groupIndex, delta, hub.length)];
    if (next === undefined || next.key === group?.key) return;
    settleArrivals();
    setHubState({ ...hubState, groupKey: next.key });
  };
  // The focused thread stays focused in the other grouping.
  const switchGrouping = () => {
    const other = grouping === "status" ? projectHub : statusHub;
    const tile = focusedThread === null ? null : tvThreadTileKey(focusedThread);
    const target = tile === null ? undefined : other.find((entry) => entry.tiles.includes(tile));
    toggleTvGrouping();
    setHubState(
      target === undefined || tile === null
        ? { ...hubState, groupKey: null }
        : { groupKey: target.key, focus: { ...hubState.focus, [target.key]: tile } },
    );
  };
  const startFx = (action: "pin" | "settle") => {
    if (focusedThread === null || fx !== null) return;
    const pinned = focusedThread.pinnedAt !== null;
    const leaves = action === "settle" || grouping === "status";
    setFx({
      key: tvThreadTileKey(focusedThread),
      kind: !leaves ? "hop" : action === "settle" || pinned ? "drop" : "lift",
      action: action === "settle" ? "settle" : pinned ? "unpin" : "pin",
      sent: false,
    });
  };
  // The animation plays first, so the card is seen leaving before the thread moves.
  const finishFx = async () => {
    if (fx === null || fx.sent || fxThread === null || group === null) return;
    const ref = scopeThreadRef(fxThread.environmentId, fxThread.id);
    const neighbor = tiles[focusIndex + 1] ?? tiles[focusIndex - 1];
    if (fx.kind === "hop") setFx(null);
    else {
      setFx({ ...fx, sent: true });
      if (neighbor !== undefined) {
        setHubState({
          ...hubState,
          travel: (hubState.travel ?? 0) + (tiles[focusIndex + 1] ? 1 : -1),
          focus: { ...hubState.focus, [group.key]: neighbor },
        });
      }
    }
    const result = await (fx.action === "settle"
      ? settleThread(ref)
      : fx.action === "pin"
        ? pinThread(ref)
        : unpinThread(ref));
    if (result._tag !== "Failure") return;
    setFx(null);
    if (isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title:
          fx.action === "settle"
            ? gt`Could not settle the thread`
            : fx.action === "pin"
              ? gt`Could not pin the thread`
              : gt`Could not unpin the thread`,
        description: error instanceof Error ? error.message : gt`An error occurred.`,
      }),
    );
  };
  const openThread = (thread: EnvironmentThreadShell) => {
    browsing.current = true;
    setDialog(null);
    closeItems();
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams({ environmentId: thread.environmentId, threadId: thread.id }),
    });
  };
  const startThread = () => {
    setDialog("launch");
  };
  const openTile = (index: number) => {
    const thread = group === null ? null : threadAt(group, index);
    if (thread) openThread(thread);
    else if (tiles[index] === TV_NEW_THREAD_TILE) startThread();
  };
  const ordered = threads.toSorted(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) ||
      tvThreadTileKey(a).localeCompare(tvThreadTileKey(b)),
  );
  const waiting = [...queues.waiting, ...queues.woke];
  const swapThread = (delta: 1 | -1, queue = ordered) => {
    if (!queue.length) return;
    const current = queue.findIndex((thread) => tvThreadTileKey(thread) === routeThreadKey);
    const next =
      queue[
        current === -1
          ? delta === 1
            ? 0
            : queue.length - 1
          : (current + delta + queue.length) % queue.length
      ];
    if (!next) return;
    if (tvThreadTileKey(next) === routeThreadKey) {
      if (queue === waiting) focusTvAnswer(pageRef.current, 1);
      return;
    }
    setSwap({ count: (swap?.count ?? 0) + 1, direction: delta === 1 ? "next" : "prev" });
    browsing.current = true;
    openThread(next);
  };
  const toHub = () => void navigate({ to: TV_HUB_PATH });
  const exitTvMode = () => {
    setTvModeEnabled(false);
    if (onHub) void navigate({ to: "/" });
  };

  const mutate = async (action: "settle" | "snooze" | "pin", until?: string) => {
    if (!selected || !canOperate) return;
    const ref = scopeThreadRef(selected.environmentId, selected.id);
    const result = await (action === "pin"
      ? selected.pinnedAt
        ? unpinThread(ref)
        : pinThread(ref)
      : action === "settle"
        ? settled
          ? unsettleThread(ref)
          : settleThread(ref)
        : until
          ? snoozeThread(ref, until)
          : unsnoozeThread(ref));
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: error instanceof Error ? error.message : gt`An error occurred.`,
        }),
      );
    }
  };
  const available = (id: TvAction) => {
    switch (id) {
      case "previous":
      case "next":
        return onHub ? tiles.length > 1 : threads.length > 0;
      case "waiting":
        return waiting.length > 0;
      case "notification":
        return !!notice.thread;
      case "grouping":
        return onHub && statusHub.length > 0;
      case "hub":
      case "focus":
      case "model":
      case "prompt":
      case "effort":
        return !!routeTarget;
      case "host":
        return routeTarget?.kind === "draft";
      case "items":
      case "diff":
        return !!routeThread;
      case "git":
      case "merge":
        return !!routeThread && !!routeProject;
      case "answer":
        return !!routeThread && queues.waiting.includes(routeThread);
      case "pin":
      case "settle":
        return !!selected && canOperate;
      case "snooze":
        return !!selected && canOperate && (snoozed || canSnooze(selected, { now: nowIso }));
      default:
        return true;
    }
  };
  const label = (id: TvAction) => {
    if (id === "snooze" && snoozed) return gt`Unsnooze`;
    if (id === "settle" && settled) return gt`Unsettle`;
    if (id === "pin" && selected?.pinnedAt) return gt`Unpin`;
    if (id === "focus" && zen) return gt`Exit focus mode`;
    if (id === "hints" && hints) return gt`Hide shortcuts`;
    if (id === "gauges") return usageVisible ? gt`Hide usage limits` : gt`Show usage limits`;
    if (id === "grouping")
      return grouping === "project" ? gt`Group by status` : gt`Group by project`;
    return resolve(tvLabels[id]);
  };
  const menu: TvAction[] = [
    "answer",
    "notification",
    "waiting",
    "threads",
    "newThread",
    "host",
    "model",
    "effort",
    "diff",
    "git",
    "merge",
    "snooze",
    "settle",
    "pin",
    "items",
    "prompt",
    "usage",
    "focus",
    "fullscreen",
    "grouping",
    "hub",
    "larger",
    "smaller",
    "gauges",
    "hints",
    "keys",
    "exit",
  ];
  const runAction = (action: TvAction) => {
    if (!available(action)) return;
    if (action !== "prompt") browsing.current = action !== "answer";
    switch (action) {
      case "threads":
      case "actions":
      case "keys":
      case "git":
      case "merge":
        setDialog(action);
        break;
      case "notification":
        if (notice.thread) openThread(notice.thread);
        break;
      case "snooze":
        if (snoozed) void mutate("snooze");
        else setDialog("snooze");
        break;
      case "settle":
      case "pin":
        if (onHub) startFx(action);
        else void mutate(action);
        break;
      case "usage":
        setDialog("usage");
        break;
      case "gauges":
        toggleTvUsage();
        break;
      case "effort":
        chat.current?.effort();
        break;
      case "host":
        chat.current?.host();
        break;
      case "focus":
        setZen(!zen);
        break;
      case "hub":
        toHub();
        break;
      case "grouping":
        switchGrouping();
        break;
      case "hints":
        toggleTvHints();
        break;
      case "larger":
        stepTvScale(1);
        break;
      case "smaller":
        stepTvScale(-1);
        break;
      case "fullscreen":
        toggleFullscreen();
        break;
      case "exit":
        exitTvMode();
        break;
      case "previous":
        if (onHub) moveFocus(-1);
        else swapThread(-1);
        break;
      case "next":
        if (onHub) moveFocus(1);
        else swapThread(1);
        break;
      case "waiting":
        swapThread(1, waiting);
        break;
      case "newThread":
        startThread();
        break;
      case "prompt":
        if (
          !browsing.current &&
          isEditableFocused() &&
          document.activeElement instanceof HTMLElement
        ) {
          browsing.current = true;
          document.activeElement.blur();
        } else {
          browsing.current = false;
          chat.current?.prompt();
        }
        break;
      case "model":
        chat.current?.model();
        break;
      case "answer": {
        const root = pageRef.current;
        const collapsed = root?.querySelector<HTMLElement>(
          '[data-pending-user-input-toggle="collapsed"]',
        );
        const focusAnswer = () => {
          if (!focusTvAnswer(root, 1)) chat.current?.prompt();
        };
        if (collapsed) {
          collapsed.click();
          requestAnimationFrame(focusAnswer);
        } else focusAnswer();
        break;
      }
      case "items":
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        itemKey("Tab");
        break;
      case "diff":
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        chat.current?.diff();
        break;
    }
  };
  const onCaptureKeyDown = useEffectEvent((event: KeyboardEvent): boolean => {
    if (event.isComposing || event.keyCode === 229 || isCommandPaletteOpen()) return false;
    const editable = isEditableFocused(event.target);
    const key = tvKey(event);
    const translated = translatedKeys.has(event);
    if (!key || dialog === "usage" || isAppModalPage(pathname)) return false;
    const action = translated
      ? tvNavigation.find((id) => tvKeys[id] === key)
      : (tvActions.find((id) => keys[id] === key) ??
        (key === "Shift++" && keys.larger === "=" ? "larger" : undefined));
    const consume = () => {
      event.preventDefault();
      event.stopPropagation();
      return true;
    };
    const nav = tvNavigation.find((id) => id === action);
    const logical = nav ? tvKeys[nav] : event.key;
    const globalKey = event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.key);
    const editor =
      event.target instanceof HTMLElement &&
      event.target.closest('[data-testid="composer-editor"]');
    // Closing a dialog can briefly restore composer focus before the deferred blur.
    const editing = editable && !(editor && browsing.current);
    if (editing && !globalKey && event.key !== "Escape") return false;
    if (event.repeat && (action === "back" || action === "confirm" || event.key === "Escape"))
      return consume();
    const picker = isModelPickerOpen();
    const layer = document.querySelector(OPEN_LAYER_SELECTOR);
    if (
      nav &&
      !translated &&
      logical !== key &&
      event.target instanceof HTMLElement &&
      (dialog || picker || layer || (!onHub && !activeRail && nav === "confirm"))
    ) {
      if (nav === "confirm" && event.target instanceof HTMLButtonElement) event.target.click();
      else {
        const mapped = new KeyboardEvent("keydown", {
          key: logical,
          code: logical,
          bubbles: true,
          cancelable: true,
          repeat: event.repeat,
          view: window,
        });
        translatedKeys.add(mapped);
        event.target.dispatchEvent(mapped);
      }
      return consume();
    }
    if (dialog) {
      if (
        (action === dialog || (action === "newThread" && dialog === "launch")) &&
        !isEditableFocused() &&
        !document.querySelector(
          '[role="alertdialog"],[role="menu"],[role="dialog"]:not([data-tv-dialog])',
        )
      ) {
        if (!event.repeat) setDialog(null);
        return consume();
      }
      return false;
    }
    if (picker || layer) return false;
    if (editing && logical === "Escape") {
      browsing.current = true;
      const active = document.activeElement;
      if (!event.repeat && active instanceof HTMLElement) active.blur();
      return consume();
    }
    if (activeRail) {
      if (event.repeat && action && !nav) return consume();
      if (action === "items") itemKey("Tab");
      else if (action === "larger" || action === "smaller" || action === "fullscreen")
        itemKey(action);
      else if (!itemKey(logical)) return false;
      return consume();
    }
    if (action && !nav) {
      if (!event.repeat) runAction(action);
      return consume();
    }
    if (!nav && (event.shiftKey || globalKey)) return false;
    if (onHub) {
      if (logical === "ArrowLeft" || logical === "ArrowRight")
        moveFocus(logical === "ArrowLeft" ? -1 : 1);
      else if (logical === "ArrowUp" || logical === "ArrowDown")
        moveGroup(logical === "ArrowUp" ? -1 : 1);
      else if (logical === "Enter") {
        if (!event.repeat) openTile(focusIndex);
      } else return false;
      return consume();
    }
    if (logical === "Escape" && zen && !chat.current?.diffOpen) {
      if (!event.repeat) setZen(false);
      return consume();
    }
    if (logical === "Escape" && chat.current?.diffOpen) {
      chat.current.diff();
      return consume();
    }
    if (logical === "Escape") {
      if (!event.repeat) toHub();
      return consume();
    }
    if (!logical.startsWith("Arrow")) return false;
    const delta = logical === "ArrowDown" || logical === "ArrowRight" ? 1 : -1;
    const vertical = logical === "ArrowDown" || logical === "ArrowUp";
    const root = pageRef.current;
    if (document.activeElement?.hasAttribute("data-tv-answer") && focusTvAnswer(root, delta))
      return consume();
    if (chat.current?.diffOpen) {
      if (!vertical) file.current?.(delta);
      else {
        const pane = root?.querySelector<HTMLElement>("[data-tv-diff]");
        const scroll =
          pane?.querySelector<HTMLElement>(".overflow-auto") ?? (pane && findScrollable(pane));
        scroll?.scrollBy({ top: delta * scroll.clientHeight * 0.75 });
      }
      return consume();
    }
    if (vertical) {
      const timeline = root?.querySelector<HTMLElement>(".messages-timeline-scroll");
      timeline?.scrollBy({ top: delta * timeline.clientHeight * 0.65 });
      return consume();
    }
    return false;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers TV key handling with the shortcut dispatcher
  useEffect(() => {
    return registerCommands({}, { capture: true, onKeyDown: (event) => onCaptureKeyDown(event) });
  }, []);

  const immersive = zen && !!routeTarget && !activeRail;
  const dock: TvAction[] = onHub
    ? ["threads", "waiting", "newThread", "grouping", "fullscreen", "actions", "keys"]
    : [
        "threads",
        "previous",
        "next",
        "answer",
        "prompt",
        "model",
        "items",
        "newThread",
        "actions",
        "focus",
      ];
  const title = pageTitle(pathname, routeTarget, routeThread, resolve);
  // In a thread the corner names its project; on the hub it names the ring.
  const groupProject = group?.ref ? (projectByKey.get(group.key) ?? null) : null;
  const startProject =
    startRef === null ? null : (projectByKey.get(scopedProjectKey(startRef)) ?? null);
  const whereProject = onHub ? groupProject : (routeProject ?? startProject);
  const whereTitle = onHub ? (group?.title ?? "T3 Code") : (whereProject?.title ?? "T3 Code");
  const travel = hubState.travel ?? 0;
  const above = hub[groupIndex - 1];
  const below = hub[groupIndex + 1];

  return (
    <div
      data-tv="stage"
      data-zen={immersive ? "" : undefined}
      data-status={selected ? tvThreadStatus(selected) : "new"}
      data-hub={onHub ? "" : undefined}
      data-expanded={activeRail?.expanded ? "" : undefined}
      onWheel={(event) => {
        if (
          !onHub ||
          dialog ||
          event.ctrlKey ||
          (event.target instanceof Element && event.target.closest('[data-tv="dock"]'))
        )
          return;
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (Math.abs(delta) < 20 || event.timeStamp - wheelAt.current < WHEEL_STEP_MS) return;
        wheelAt.current = event.timeStamp;
        moveFocus(delta > 0 ? 1 : -1);
      }}
      data-hints={hints ? "" : undefined}
    >
      <div data-tv="sky" aria-hidden="true">
        <div
          data-tv="parallax"
          style={{
            transform: `translateX(${-3 * Math.sin(travel * 0.65)}vw)`,
          }}
        />
      </div>
      <div data-tv="street" aria-hidden="true">
        <div />
      </div>
      <div data-tv="hud" data-edge="top">
        {onHub ? (
          <div data-tv="where">
            <button type="button" onClick={() => runAction("threads")}>
              <span data-tv="signal" aria-hidden="true" />
              {label("threads")}
            </button>
            {group && (
              <>
                <b>
                  <ProjectName project={whereProject} title={whereTitle} />
                </b>
                <span data-tv="group-count">{group.threads.length}</span>
                {hub.length > 1 && (
                  <>
                    <button
                      type="button"
                      data-tv="where-step"
                      disabled={!above}
                      aria-label={above?.title ?? label("up")}
                      onClick={() => moveGroup(-1)}
                    >
                      <ChevronUpIcon />
                    </button>
                    <button
                      type="button"
                      data-tv="where-step"
                      disabled={!below}
                      aria-label={below?.title ?? label("down")}
                      onClick={() => moveGroup(1)}
                    >
                      <ChevronDownIcon />
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        ) : (
          <button type="button" data-tv="where" onClick={toHub} aria-label={gt`Back to the hub`}>
            {hints && <Kbd>{legend("back")}</Kbd>}
            <b>
              <ProjectName project={whereProject} title={whereTitle} />
            </b>
            {routeThread?.branch && (
              <span>
                <GitBranchIcon />
                {routeThread.branch}
              </span>
            )}
          </button>
        )}
        {routeTarget && (routeThread || draft) ? (
          <TvUsageHud
            thread={routeThread}
            target={routeTarget?.kind === "draft" ? routeTarget.draftId : routeTarget.threadRef}
            environmentId={(routeThread ?? draft)!.environmentId}
            now={nowMs}
            onOpen={() => runAction("usage")}
            legend={hints ? legend("usage") : ""}
          />
        ) : (
          <button type="button" data-tv="usage" onClick={() => runAction("usage")}>
            {hints && <Kbd>{legend("usage")}</Kbd>}
            <GaugeIcon className="size-5" />
            {gt`Usage`}
          </button>
        )}
      </div>

      {notice.visible && notice.thread && !activeRail && (
        <button type="button" data-tv="notice" onClick={() => runAction("notification")}>
          <BellIcon className="size-5 shrink-0" />
          <span role="status" className="truncate">
            {queues.woke.includes(notice.thread)
              ? gt`Woke up`
              : resolve(statusLabels[tvThreadStatus(notice.thread)])}{" "}
            · {notice.thread.title}
          </span>
          <Kbd>{legend("notification")}</Kbd>
        </button>
      )}
      <div
        data-tv="ring"
        data-away={!ringInFront ? "" : undefined}
        data-tv-move=""
        inert={!onHub}
        style={{
          transform: ringInFront
            ? `translateZ(${-RING_RADIUS_VW}vw)`
            : `translateZ(${-RING_RADIUS_VW + 53}vw)`,
        }}
      >
        {/* Every ring is stacked in one column; only the current one and its neighbours mount. */}
        {hub.map((entry, row) => {
          const offset = row - groupIndex;
          if (Math.abs(offset) > 1) return null;
          const rowFocus = focusOf(entry);
          const entryProject = entry.ref ? (projectByKey.get(entry.key) ?? null) : null;
          return (
            <div
              key={entry.key}
              data-tv="ring-row"
              data-tv-move=""
              inert={offset !== 0}
              style={{ transform: `translateY(${offset * RING_ROW_GAP_VW}vw)` }}
            >
              {visibleTvSlots(entry.tiles, rowFocus, travel).map((slot) => {
                const { tile, index } = slot;
                const thread = threadAt(entry, index);
                const project = thread ? projectOf(thread) : entryProject;
                const environmentId = thread?.environmentId ?? entry.ref?.environmentId;
                const machine = environmentId ? machines.get(environmentId) : null;
                const focused = offset === 0 && index === rowFocus;
                const cardFx = fx?.key === tile ? fx.kind : undefined;
                return (
                  <div
                    key={slot.key}
                    data-tv="slot"
                    data-depth={Math.abs(slot.distance)}
                    data-tv-move=""
                    style={{
                      transform: `rotateY(${slot.angle}deg) translateZ(${RING_RADIUS_VW}vw) rotateY(${-slot.angle * 0.24}deg)`,
                      opacity: slot.opacity,
                    }}
                  >
                    <button
                      type="button"
                      data-tv="card"
                      data-focused={focused ? "" : undefined}
                      data-fx={cardFx}
                      data-arrived={seen.fresh.includes(tile) ? "" : undefined}
                      tabIndex={focused ? 0 : -1}
                      onPointerMove={(event) => {
                        if (!focused || event.pointerType === "touch") return;
                        const card = event.currentTarget;
                        const slotRect = card.parentElement?.getBoundingClientRect();
                        if (!slotRect || !slotRect.width || !slotRect.height) return;
                        const x = (event.clientX - slotRect.left) / slotRect.width - 0.5;
                        const y = (event.clientY - slotRect.top) / slotRect.height - 0.5;
                        card.style.setProperty("--tv-yaw", `${x * 8}deg`);
                        card.style.setProperty("--tv-pitch", `${-y * 7}deg`);
                      }}
                      onClick={() => (focused ? openTile(index) : moveFocus(slot.distance))}
                      onAnimationEnd={(event) => {
                        if (cardFx !== undefined && event.animationName.startsWith("tv-fx-")) {
                          void finishFx();
                        }
                      }}
                    >
                      <TvWindow>
                        <span data-tv="card-project">
                          {project && (
                            <span data-tv="project-icon" className="dark">
                              <ProjectFavicon project={project} className="size-full" />
                            </span>
                          )}
                          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                            <strong className="line-clamp-3 leading-tight font-semibold wrap-anywhere">
                              {project?.title ?? (thread ? gt`Project` : entry.title)}
                            </strong>
                            {machine && (
                              <span
                                data-tv="machine"
                                className="flex items-center gap-1.5 font-medium text-primary"
                              >
                                <MonitorIcon className="size-[1.1em] shrink-0" />
                                <span className="truncate">{machine}</span>
                              </span>
                            )}
                          </span>
                        </span>
                        {thread ? (
                          <>
                            <span data-tv="pip" data-status={tvThreadStatus(thread)}>
                              {resolve(statusLabels[tvThreadStatus(thread)])}
                            </span>
                            <span data-tv="card-heading">
                              <span data-tv="card-title">{thread.title}</span>
                              {thread.branch && (
                                <span data-tv="location">
                                  <GitBranchIcon />
                                  {thread.branch}
                                </span>
                              )}
                            </span>
                            <span data-tv="card-meta">
                              {thread.pinnedAt === null ? null : (
                                <b>
                                  <T>Pinned</T>
                                </b>
                              )}
                              <span>
                                <CpuIcon />
                                {thread.modelSelection.model}
                              </span>
                              <span>
                                <ClockIcon />
                                {formatRelativeTimeLabel(thread.updatedAt, nowMs)}
                              </span>
                            </span>
                          </>
                        ) : (
                          <>
                            <span data-tv="pip" data-status="new">
                              <T>New thread</T>
                            </span>
                            <span data-tv="card-heading">
                              <span data-tv="card-title">
                                <T>Start a thread here</T>
                              </span>
                            </span>
                            <span data-tv="card-meta">
                              <span>
                                <T>Speak or type the prompt next</T>
                              </span>
                            </span>
                          </>
                        )}
                      </TvWindow>
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {onHub && (
        <div data-tv="position">
          {group ? (
            <>
              {tiles.length > 1 && (
                <button type="button" aria-label={label("previous")} onClick={() => moveFocus(-1)}>
                  <ChevronLeftIcon />
                </button>
              )}
              <button type="button" data-tv="select" onClick={() => openTile(focusIndex)}>
                {hints && <Kbd>{legend("confirm")}</Kbd>}
                {label("confirm")}
                {tiles.length > 1 && (
                  <span>
                    {focusIndex + 1} / {tiles.length}
                  </span>
                )}
              </button>
              {tiles.length > 1 && (
                <button type="button" aria-label={label("next")} onClick={() => moveFocus(1)}>
                  <ChevronRightIcon />
                </button>
              )}
            </>
          ) : (
            <button type="button" data-tv="select" onClick={startThread}>{gt`New thread`}</button>
          )}
        </div>
      )}
      <div
        ref={pageRef}
        data-tv="page"
        data-tv-move=""
        inert={onHub || activeRail?.open === true}
        onClickCapture={openLink}
        onPointerDownCapture={(event) => {
          browsing.current = !(
            event.target instanceof Element && event.target.closest('[data-slot="composer-shell"]')
          );
        }}
        onFocusCapture={(event) => {
          const target = event.target;
          // Deferred: blurring inside the focus event re-enters the editor mid-render.
          if (browsing.current && target.closest('[data-testid="composer-editor"]'))
            setTimeout(() => {
              if (browsing.current && target === document.activeElement) target.blur();
            }, 0);
        }}
        data-swing={
          swap === null ? undefined : `${swap.direction}-${swap.count % 2 === 0 ? "a" : "b"}`
        }
        data-spawn={routeTarget?.kind === "draft" ? "" : undefined}
        style={
          ringInFront
            ? { transform: "translateZ(-65vw) rotateX(7deg)", opacity: 0, pointerEvents: "none" }
            : activeRail?.open
              ? { transform: "translateZ(-45vw)", opacity: 0.35 }
              : undefined
        }
      >
        <TvWindow title={title}>
          <TvControls value={{ chat, file, pickModel, setPickModel, zen }}>{children}</TvControls>
        </TvWindow>
        {activeRail !== null && !activeRail.open ? (
          <TvItemRail items={activeRail.items} index={activeRail.index} onPick={pickItem} />
        ) : null}
      </div>

      <div
        ref={itemRef}
        data-tv="item"
        data-tv-move=""
        inert={activeRail?.open !== true}
        style={
          activeRail?.open
            ? undefined
            : {
                transform: "translateY(18vw) translateZ(-60vw) rotateX(-35deg)",
                opacity: 0,
                pointerEvents: "none",
              }
        }
      >
        {activeItem === null ? null : (
          <TvWindow title={activeItem.label}>
            {activeRail?.open ? (
              <TvItemBody
                key={activeItem.key}
                item={activeItem}
                thread={itemThread}
                zoom={activeRail.zoom ?? 1}
              />
            ) : null}
          </TvWindow>
        )}
      </div>

      {dialog === "usage" && (
        <Suspense fallback={null}>
          <TvUsage onDismiss={() => setDialog(null)} />
        </Suspense>
      )}
      {dialog === "launch" && (
        <TvLauncher
          projects={projects.filter((p) => p.archivedAt == null)}
          initial={
            routeProject ? scopeProjectRef(routeProject.environmentId, routeProject.id) : startRef
          }
          onClose={() => setDialog(null)}
          onStart={(ref) => {
            setDialog(null);
            browsing.current = true;
            void handleNewThread(ref, { environmentSelection: "manual" }).then((opened) =>
              setPickModel(opened?.draftId ?? null),
            );
          }}
        />
      )}
      {dialog === "keys" && <TvBindings keys={keys} onClose={() => setDialog(null)} />}
      {dialog === "threads" && (
        <TvSwitcher
          queues={queues}
          current={routeThreadKey}
          projectOf={projectOf}
          now={nowMs}
          onPick={openThread}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "actions" && (
        <TvActions
          actions={menu.filter(available)}
          legend={legend}
          label={label}
          onClose={() => setDialog(null)}
          run={(id) => {
            setDialog(null);
            runAction(id);
          }}
        />
      )}
      {dialog === "snooze" && selected && (
        <TvSnooze
          environmentId={selected.environmentId}
          onClose={() => setDialog(null)}
          onPick={(until) => {
            setDialog(null);
            void mutate("snooze", until);
          }}
        />
      )}
      {(dialog === "git" || dialog === "merge") && routeThread && routeProject && (
        <Suspense fallback={null}>
          <TvSourceControl
            thread={routeThread}
            project={routeProject}
            merge={dialog === "merge"}
            onClose={() => setDialog(null)}
          />
        </Suspense>
      )}
      {activeRail?.expanded && (
        <button
          type="button"
          data-tv="restore"
          data-kind={activeItem?.kind}
          onClick={() => itemKey("fullscreen")}
          aria-label={gt`Back`}
        >
          <MinimizeIcon className="size-4" />
          {legend("fullscreen")}
        </button>
      )}
      {immersive && (
        <button
          type="button"
          data-tv="restore"
          aria-label={label("focus")}
          onClick={() => setZen(false)}
        >
          <MinimizeIcon className="size-4" />
          {legend("focus")}
        </button>
      )}
      <div data-tv="hud" data-edge="bottom">
        <div data-tv="dock">
          {activeRail ? (
            <TvPreviewControls activeRail={activeRail} itemKey={itemKey} legend={legend} />
          ) : (
            dock.filter(available).map((id) => {
              const Icon = dockIcons[id];
              const button = legend(id);
              return (
                <button
                  type="button"
                  key={id}
                  data-action={id}
                  aria-label={id === "prompt" ? undefined : label(id)}
                  onMouseDown={(event) => {
                    if (id === "prompt") event.preventDefault();
                  }}
                  onClick={() => runAction(id)}
                >
                  {id === "prompt" ? (
                    <>
                      <span data-tv="start-prompt">
                        {hints && <Kbd data-button={button}>{button}</Kbd>}
                        {label(id)}
                      </span>
                      <span data-tv="leave-prompt">
                        {hints && <Kbd>{legend("back")}</Kbd>}
                        {label("back")}
                      </span>
                    </>
                  ) : (
                    <>
                      {hints && <Kbd data-button={button}>{button}</Kbd>}
                      {Icon && <Icon />}
                      {!iconOnly.has(id) && label(id)}
                    </>
                  )}
                  {id === "waiting" && <b>{waiting.length}</b>}
                  {id === "threads" && !onHub && waiting.length > 0 && (
                    <b className="rounded-full bg-warning px-1.5 text-background">
                      {waiting.length}
                    </b>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/** A project's name with its icon; a status ring has a name and no project. */
function ProjectName({
  project,
  title,
}: {
  readonly project: EnvironmentProject | null;
  readonly title: string;
}) {
  return (
    <span data-tv="project-name">
      {project === null ? null : <ProjectFavicon project={project} className="size-[1em]" />}
      <span>{title}</span>
    </span>
  );
}
