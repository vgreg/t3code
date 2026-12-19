import { useGT, useMessages } from "gt-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useConnectedEnvironmentIds, useEnvironments } from "../../state/environments";
import { setTvShortcuts, useTvMode } from "../../tvMode";
import {
  Dialog,
  DialogPopup,
  DialogTitle,
  DialogHeader,
  DialogPanel,
  DialogFooter,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Kbd } from "../ui/kbd";
import { ProjectFavicon } from "../ProjectFavicon";
import { tvActions, tvBindings, tvLegend, tvKey, tvLabels, type TvAction } from "./tvControls";

import { TvDialogHints } from "./TvDialogHints";

export function moveRow(event: KeyboardEvent, selector = "[data-tv-row]:not(:disabled)") {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector));
  if (!rows.length) return;
  event.preventDefault();
  const i = rows.findIndex((row) => row === document.activeElement);
  rows[i < 0 ? 0 : (i + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
}

export function TvLauncher({
  projects,
  initial,
  onStart,
  onClose,
}: {
  projects: readonly EnvironmentProject[];
  initial: ScopedProjectRef | null;
  onStart: (project: ScopedProjectRef) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const { shortcuts, legends } = useTvMode();
  const keys = tvBindings(shortcuts);
  const list = useRef<HTMLDivElement>(null);
  const { environments } = useEnvironments();
  const connected = useConnectedEnvironmentIds();
  const machines = environments.filter(
    (machine) =>
      connected.includes(machine.environmentId) &&
      projects.some((p) => p.environmentId === machine.environmentId),
  );
  const [selected, setSelected] = useState(initial?.environmentId);
  const index = Math.max(
    0,
    machines.findIndex((m) => m.environmentId === selected),
  );
  const machine = machines[index];
  const choices = projects.filter((p) => p.environmentId === machine?.environmentId);
  const titles = new Map<string, number>();
  for (const project of choices) titles.set(project.title, (titles.get(project.title) ?? 0) + 1);
  const start = choices.find((p) => p.id === initial?.projectId) ?? choices[0];
  const step = (direction: number) =>
    setSelected(machines[(index + direction + machines.length) % machines.length]?.environmentId);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup
        data-tv-dialog="launch"
        initialFocus={() => list.current?.querySelector<HTMLElement>("[data-current]") ?? true}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            step(e.key === "ArrowRight" ? 1 : -1);
          } else moveRow(e);
        }}
      >
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{gt`New thread`}</DialogTitle>
            <TvDialogHints />
          </div>
        </DialogHeader>
        <DialogPanel>
          {machine ? (
            <>
              <div className="flex items-center justify-between gap-2 text-primary">
                <Button variant="outline" disabled={machines.length < 2} onClick={() => step(-1)}>
                  {tvLegend(keys, legends, "left", resolve)}
                </Button>
                <strong className="truncate">{machine.label}</strong>
                <Button variant="outline" disabled={machines.length < 2} onClick={() => step(1)}>
                  {tvLegend(keys, legends, "right", resolve)}
                </Button>
              </div>
              <div
                key={machine.environmentId}
                data-tv="choices"
                ref={(node) => {
                  if (!node || node === list.current) return;
                  list.current = node;
                  node.querySelector<HTMLElement>("[data-current]")?.focus();
                }}
              >
                {choices.map((project) => (
                  <button
                    type="button"
                    key={project.id}
                    data-current={project === start ? "" : undefined}
                    data-tv-row=""
                    onClick={() => onStart(scopeProjectRef(project.environmentId, project.id))}
                  >
                    <span data-tv="thumbnail" className="dark">
                      <ProjectFavicon project={project} className="size-[2.4em]" defer />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
                      <strong className="truncate font-semibold">{project.title}</strong>
                      {titles.get(project.title) !== 1 && (
                        <small className="truncate" dir="rtl">
                          <bdi>{project.workspaceRoot}</bdi>
                        </small>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            gt`No projects found`
          )}
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}

export function TvBindings({
  keys,
  onClose,
}: {
  keys: Record<TvAction, string>;
  onClose: () => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const { legends = {} } = useTvMode();
  const first = useRef<HTMLButtonElement>(null);
  const [capture, setCapture] = useState<TvAction | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup
        data-tv-dialog=""
        initialFocus={first}
        data-keybinding-capture={capture ? "" : undefined}
        onKeyDownCapture={(e) => {
          if (e.target instanceof HTMLInputElement) {
            if (e.key === "Escape" || e.key === "Enter") {
              e.stopPropagation();
              e.preventDefault();
              e.target.closest("[data-tv-binding]")?.querySelector("button")?.focus();
            }
            return;
          }
          if (!capture) {
            if (e.key === "ArrowRight" && e.target instanceof HTMLElement) {
              e.target.closest("[data-tv-binding]")?.querySelector("input")?.select();
              e.preventDefault();
            }
            moveRow(e);
            return;
          }
          e.stopPropagation();
          e.preventDefault();
          if (e.key === "Escape") {
            setCapture(null);
            return;
          }
          const key = tvKey(e);
          if (!key || e.repeat || e.nativeEvent.isComposing) return;
          const other = tvActions.find((action) => keys[action] === key);
          setTvShortcuts({ ...keys, ...(other ? { [other]: keys[capture] } : {}), [capture]: key });
          setCapture(null);
        }}
      >
        <DialogHeader>
          <DialogTitle>{gt`Keyboard shortcuts`}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="mb-3 text-sm text-muted-foreground">{gt`Press a key to rebind. Use the right column for controller labels.`}</div>
          <div data-tv="choices">
            {tvActions.map((action) => (
              <div className="flex items-center gap-2" key={action} data-tv-binding="">
                <button
                  type="button"
                  ref={action === "threads" ? first : undefined}
                  data-tv-row=""
                  onClick={() => setCapture(capture === action ? null : action)}
                >
                  {resolve(tvLabels[action])}
                  <Kbd>{capture === action ? gt`Press shortcut` : keys[action]}</Kbd>
                </button>
                <div className="w-24 shrink-0">
                  <Input
                    maxLength={12}
                    aria-label={gt`Button label for ${{ action: resolve(tvLabels[action]) }}`}
                    placeholder={tvLegend(keys, undefined, action, resolve)}
                    value={legends[action] ?? ""}
                    onChange={(event) =>
                      setTvShortcuts(keys, { ...legends, [action]: event.target.value })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button
            variant="outline"
            data-tv-row=""
            onClick={() => {
              setCapture(null);
              setTvShortcuts({}, {});
            }}
          >{gt`Reset`}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
