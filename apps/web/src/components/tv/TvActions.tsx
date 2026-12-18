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

function TvMenu({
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

export function TvActions({
  actions,
  legend,
  label,
  run,
  onClose,
}: {
  actions: readonly TvAction[];
  legend: (id: TvAction) => string;
  label: (id: TvAction) => string;
  run: (id: TvAction) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  return (
    <TvMenu title={gt`Actions`} onClose={onClose}>
      {actions.map((id) => (
        <button type="button" key={id} data-tv-row="" onClick={() => run(id)}>
          {label(id)}
          <Kbd>{legend(id)}</Kbd>
        </button>
      ))}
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
