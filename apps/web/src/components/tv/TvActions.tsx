import { useRef, useState, type ReactNode } from "react";
import { useGT, useMessages } from "gt-react";
import { useClientSettings } from "../../hooks/useSettings";
import { pickSnoozePreset, resolveSnoozePresets } from "../Sidebar.snooze";
import type { EnvironmentId } from "@t3tools/contracts";
import { Dialog, DialogPopup, DialogTitle } from "../ui/dialog";
import { Kbd } from "../ui/kbd";
import { moveRow } from "./TvDialogs";
import { TvDialogHints } from "./TvDialogHints";
import { tvLabels, type TvAction } from "./tvControls";

export function TvMenu({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup
        data-tv-dialog="actions"
        initialFocus={() =>
          list.current?.querySelector<HTMLElement>("[data-tv-row]:not(:disabled)") ?? true
        }
        onKeyDown={moveRow}
      >
        <div className="flex flex-wrap items-center gap-2 px-6 pt-5 pb-3">
          <DialogTitle>{title}</DialogTitle>
          <TvDialogHints />
        </div>
        <div className="mx-4 mb-4" ref={list} data-tv="choices">
          {children}
        </div>
      </DialogPopup>
    </Dialog>
  );
}

const actionGroups: TvAction[][] = [
  ["answer", "notification", "waiting"],
  ["threads", "newThread"],
  ["git", "merge", "diff"],
  ["snooze", "pin", "settle"],
  ["host", "model", "effort", "prompt", "items"],
  ["usage", "gauges"],
  ["focus", "fullscreen", "grouping", "hub", "larger", "smaller"],
  ["hints", "keys", "exit"],
];

export function TvActions({
  available,
  legend,
  label,
  run,
  onClose,
}: {
  available: (id: TvAction) => boolean;
  legend: (id: TvAction) => string;
  label: (id: TvAction) => string;
  run: (id: TvAction) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  return (
    <TvMenu title={gt`Actions`} onClose={onClose}>
      {actionGroups.map((group) => {
        const actions = group.filter(available);
        if (!actions.length) return null;
        return (
          <div
            key={group[0]}
            className="border-t border-border/60 py-1.5 first:border-0 first:pt-0 last:pb-0"
          >
            {actions.map((id) => {
              const button = legend(id);
              return (
                <button type="button" key={id} data-tv-row="" onClick={() => run(id)}>
                  {label(id)}
                  <Kbd data-button={button}>{button}</Kbd>
                </button>
              );
            })}
          </div>
        );
      })}
    </TvMenu>
  );
}

export function TvSnooze({
  environmentId,
  onPick,
  onClose,
}: {
  environmentId: EnvironmentId;
  onPick: (until: string) => void;
  onClose: () => void;
}) {
  const m = useMessages();
  const timestampFormat = useClientSettings((s) => s.timestampFormat);
  const [shown] = useState(() =>
    resolveSnoozePresets(new Date(), timestampFormat, environmentId, m),
  );
  return (
    <TvMenu title={m(tvLabels.snooze)} onClose={onClose}>
      {shown.map((preset) => (
        <button
          type="button"
          data-tv-row=""
          key={preset.id}
          onClick={() => {
            const choice = pickSnoozePreset(shown, preset.id, timestampFormat, environmentId, m);
            if (choice) onPick(choice.snoozedUntil);
          }}
        >
          {preset.label}
          <small>{preset.whenLabel}</small>
        </button>
      ))}
    </TvMenu>
  );
}
