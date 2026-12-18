import { useRef } from "react";
import { useGT } from "gt-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useEnvironmentQuery } from "../../state/query";
import { vcsEnvironment } from "../../state/vcs";
import { Dialog, DialogPopup, DialogTitle } from "../ui/dialog";
import ThreadGitActionsControl from "../GitActionsControl";
import { ThreadDetailsThreadPrRows } from "../chat/ThreadDetailsPrRows";
import { moveRow } from "./TvDialogs";
import { TvDialogHints } from "./TvDialogHints";

export default function TvSourceControl({
  thread,
  project,
  merge,
  onClose,
}: {
  thread: EnvironmentThreadShell;
  project: EnvironmentProject;
  merge: boolean;
  onClose: () => void;
}) {
  const gt = useGT();
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  const cwd = thread.worktreePath ?? project.workspaceRoot;
  const { data } = useEnvironmentQuery(
    vcsEnvironment.status({ environmentId: thread.environmentId, input: { cwd } }),
  );
  const list = useRef<HTMLDivElement>(null);
  const selector = '[data-tv-source] button:not(:disabled):not([aria-disabled="true"])';
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup
        data-tv-dialog="source"
        initialFocus={() =>
          list.current?.querySelector<HTMLElement>(selector) ?? list.current ?? true
        }
        onKeyDown={(event) => {
          if (event.target instanceof HTMLElement && event.currentTarget.contains(event.target))
            moveRow(event, selector);
        }}
      >
        <div className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{merge ? gt`Pull requests` : gt`Git actions`}</DialogTitle>
            <TvDialogHints />
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {project.title} · {thread.branch ?? cwd}
          </p>
          <div
            data-tv-source=""
            className="peer flex min-w-0 flex-col gap-2"
            ref={list}
            tabIndex={-1}
          >
            {merge ? (
              <ThreadDetailsThreadPrRows
                threadRef={ref}
                project={project}
                branchPr={data?.pr ?? null}
                branchSourceControlProvider={data?.sourceControlProvider}
                composerTarget={ref}
              />
            ) : (
              <ThreadGitActionsControl
                activeThreadRef={ref}
                gitCwd={cwd}
                name={project.title}
                showChanges={false}
              />
            )}
          </div>
          <p className="hidden text-muted-foreground peer-empty:block">
            {merge ? gt`No pull requests` : gt`No changes`}
          </p>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
