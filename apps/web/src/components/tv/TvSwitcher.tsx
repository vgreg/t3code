import { useRef, useState } from "react";
import { CheckIcon, InboxIcon } from "lucide-react";
import { msg, useGT, useMessages } from "gt-react";
import { useTvMode } from "../../tvMode";
import { tvBindings, tvLegend } from "./tvControls";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { snoozeWakeLabel } from "../Sidebar.snooze";
import { useEnvironments } from "../../state/environments";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { ProjectFavicon } from "../ProjectFavicon";
import { Dialog, DialogPopup, DialogTitle } from "../ui/dialog";
import { tvThreadStatus, tvThreadTileKey, type TvQueues } from "./tvHub.logic";
import { moveRow } from "./TvDialogs";
import { TvDialogHints } from "./TvDialogHints";

const groups = [
  ["active", msg("Active")],
  ["waiting", msg("Waiting on you")],
  ["woke", msg("Woke up")],
  ["working", msg("Working")],
  ["snoozed", msg("Snoozed")],
  ["settled", msg("Settled")],
] as const;

export const statusLabels = {
  approval: msg("Needs approval"),
  input: msg("Asks you"),
  failed: msg("Failed"),
  working: msg("Working"),
  idle: msg("Idle"),
};

const PAGE_SIZE = 40;

export function TvSwitcher({
  queues,
  current,
  projectOf,
  now,
  onPick,
  onClose,
}: {
  queues: TvQueues;
  current: string | null;
  projectOf: (thread: EnvironmentThreadShell) => EnvironmentProject | null;
  now: number;
  onPick: (thread: EnvironmentThreadShell) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { shortcuts, legends } = useTvMode();
  const keys = tvBindings(shortcuts);
  const { environments } = useEnvironments();
  const machines = new Map(environments.map((machine) => [machine.environmentId, machine.label]));
  const [tab, setTab] = useState(0);
  const [start, setStart] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const selectedRowOrTab = () =>
    list.current?.querySelector<HTMLElement>("[data-current]") ??
    tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]');
  const group = groups[tab] ?? groups[0];
  const rows = queues[group[0]];
  const offset = Math.min(
    start,
    Math.max(0, Math.floor((rows.length - 1) / PAGE_SIZE) * PAGE_SIZE),
  );
  const visible = rows.slice(offset, offset + PAGE_SIZE);
  const first = visible.find((thread) => tvThreadTileKey(thread) !== current) ?? visible[0];
  const select = (index: number) => {
    setTab((index + groups.length) % groups.length);
    setStart(0);
  };
  const woke = new Set(queues.woke);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup
        data-tv-dialog="threads"
        className="max-w-3xl"
        initialFocus={() => selectedRowOrTab() ?? true}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            select(tab + (event.key === "ArrowRight" ? 1 : -1));
          } else moveRow(event);
        }}
      >
        <div className="flex items-center gap-3 px-6 pt-5 pb-3">
          <DialogTitle>{gt`Threads`}</DialogTitle>
          <TvDialogHints canConfirm={rows.length > 0} />
        </div>
        <div className="mx-4 mb-3 flex items-center gap-1 border-b text-muted-foreground">
          <button
            type="button"
            className="shrink-0 px-1 text-sm hover:text-primary"
            onClick={() => select(tab - 1)}
          >
            {tvLegend(keys, legends, "left", m)}
          </button>
          <div ref={tabs} className="flex flex-1 gap-1 overflow-x-auto" role="tablist">
            {groups.map(([id, label], index) => (
              <button
                type="button"
                role="tab"
                aria-selected={tab === index}
                key={id}
                ref={
                  tab === index
                    ? (node) => node?.scrollIntoView({ block: "nearest", inline: "nearest" })
                    : undefined
                }
                className="flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm font-medium hover:text-foreground aria-selected:border-foreground aria-selected:text-foreground"
                onClick={() => select(index)}
              >
                {m(label)}
                {queues[id].length > 0 && (
                  <span className="text-xs tabular-nums opacity-80">{queues[id].length}</span>
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="shrink-0 px-1 text-sm hover:text-primary"
            onClick={() => select(tab + 1)}
          >
            {tvLegend(keys, legends, "right", m)}
          </button>
        </div>
        <div
          data-tv="choices"
          className="mx-4 mb-4"
          key={group[0] + offset}
          ref={(node) => {
            if (!node || node === list.current) return;
            list.current = node;
            selectedRowOrTab()?.focus();
          }}
        >
          {offset > 0 && (
            <button
              type="button"
              data-tv-row=""
              onClick={() => setStart(offset - PAGE_SIZE)}
            >{gt`Previous page`}</button>
          )}
          {visible.map((thread) => {
            const key = tvThreadTileKey(thread);
            const project = projectOf(thread);
            const status = tvThreadStatus(thread);
            return (
              <button
                key={key}
                type="button"
                data-tv-row=""
                data-current={thread === first ? "" : undefined}
                aria-current={key === current}
                onClick={() => onPick(thread)}
              >
                {project && (
                  <span data-tv="thumbnail" className="dark">
                    <ProjectFavicon project={project} className="size-[2.4em]" defer />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                  <span className="flex items-center gap-2">
                    <strong className="truncate font-semibold">{thread.title}</strong>
                    {key === current && (
                      <CheckIcon className="size-[1em] shrink-0 text-muted-foreground" />
                    )}
                  </span>
                  <small className="truncate">
                    {[
                      project?.title,
                      machines.get(thread.environmentId),
                      thread.modelSelection.model,
                    ]
                      .filter(Boolean)
                      .join("  ·  ")}
                  </small>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span data-tv="pip" data-status={status}>
                    {woke.has(thread) ? gt`Woke up` : m(statusLabels[status])}
                  </span>
                  <small>
                    {group[0] === "snoozed" && thread.snoozedUntil
                      ? snoozeWakeLabel(
                          thread.snoozedUntil,
                          { now: new Date(now).toISOString() },
                          m,
                        )
                      : formatRelativeTimeLabel(thread.updatedAt, now)}
                  </small>
                </span>
              </button>
            );
          })}
          {!rows.length && (
            <p
              role="status"
              className="flex flex-col items-center justify-center gap-3 text-muted-foreground"
            >
              <InboxIcon className="size-8 opacity-70" />
              {gt`No threads`}
            </p>
          )}
          {offset + PAGE_SIZE < rows.length && (
            <button
              type="button"
              data-tv-row=""
              onClick={() => setStart(offset + PAGE_SIZE)}
            >{gt`Next page`}</button>
          )}
        </div>
      </DialogPopup>
    </Dialog>
  );
}
