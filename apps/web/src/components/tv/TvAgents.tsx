import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { formatSubagentDisplayTitle } from "@t3tools/client-runtime/state/subagent-display";
import {
  deriveThreadSubagentsOverview,
  subagentThreadTarget,
  type SubagentThreadTarget,
} from "@t3tools/client-runtime/state/thread-subagents";
import { subagentRequest } from "@t3tools/client-runtime/state/threads";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { BotIcon } from "lucide-react";
import {
  useDescendantSubagentShells,
  useHiddenThreadKeys,
  useQuietThreadProjection,
  useReopenedRemoteTasks,
} from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { useLinkedEnvironments } from "../../state/peerLinks";
import { threadRelationshipStatusLabel } from "../chat/ThreadRelationshipIcon";
import { TvMenu } from "./TvActions";

export interface TvAgent extends SubagentThreadTarget {
  readonly title: string;
  readonly status: string;
  readonly detail: string | undefined;
  readonly attention: boolean;
}

export function useTvAgents(ref: ScopedThreadRef | null) {
  const m = useMessages();
  const gt = useGT();
  const projection = useQuietThreadProjection(ref)?.projection;
  const shells = useDescendantSubagentShells(ref);
  const hidden = useHiddenThreadKeys();
  const reopenedRemoteTaskIds = useReopenedRemoteTasks(ref);
  const { presentationById } = useEnvironments();
  const remote = projection?.subagents.find((agent) => agent.remoteChild)?.remoteChild;
  const links = useLinkedEnvironments(
    remote && ref ? ref.environmentId : null,
    remote?.environmentId,
  );
  if (!ref || (!projection?.subagents.length && !shells.length)) return [];
  const { environmentId, threadId } = ref;
  const isThreadHidden = (id: ScopedThreadRef["threadId"]) =>
    hidden.has(scopedThreadKey(scopeThreadRef(environmentId, id)));
  const overview = deriveThreadSubagentsOverview({
    currentThreadId: threadId,
    projection,
    shells,
    reopenedRemoteTaskIds,
    isThreadHidden,
    resolve: m,
  });
  const targets = new Map<string, TvAgent>();
  const add = (agent: TvAgent) => {
    const key = scopedThreadKey(agent);
    if (key !== scopedThreadKey(ref) && !hidden.has(key)) targets.set(key, agent);
  };
  for (const row of overview.rows) {
    if (row.parentThreadId !== threadId) continue;
    const { subagent, childShell, childThreadId } = row;
    for (const member of row.rawSubagent?.workflow?.agents ?? []) {
      if (!member.childThreadId) continue;
      add({
        environmentId,
        threadId: member.childThreadId,
        title: member.label,
        status: threadRelationshipStatusLabel(member.state, m),
        detail: member.model,
        attention: false,
      });
    }
    const target = subagentThreadTarget(
      { childThreadId, ...(subagent?.remoteChild ? { remoteChild: subagent.remoteChild } : {}) },
      environmentId,
      (id) => {
        const own = presentationById.get(id);
        return own ? { connected: own.connection.phase === "connected" } : undefined;
      },
      (id) => links.has(id),
    );
    if (!target || childShell?.deletedAt) continue;
    const request = childShell && subagentRequest(childShell);
    add({
      ...target,
      title: formatSubagentDisplayTitle(childShell?.title || subagent?.title || gt`Subagent`),
      status:
        request === "approval"
          ? gt`Needs approval`
          : request === "user_input"
            ? gt`Needs input`
            : threadRelationshipStatusLabel(row.status, m),
      detail:
        subagent?.remoteChild?.label ??
        childShell?.modelSelection.model ??
        subagent?.modelSelection?.model,
      attention: !!request,
    });
  }
  return [...targets.values()].sort((a, b) => Number(b.attention) - Number(a.attention));
}

export function TvAgents({
  agents,
  onPick,
  onClose,
}: {
  agents: readonly TvAgent[];
  onPick: (agent: TvAgent) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  return (
    <TvMenu title={gt`Subagents`} onClose={onClose}>
      {agents.map((agent) => (
        <button
          key={scopedThreadKey(agent)}
          type="button"
          data-tv-row=""
          onClick={() => onPick(agent)}
        >
          <BotIcon className="size-5 shrink-0 text-primary" />
          <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
            <strong className="truncate font-semibold">{agent.title}</strong>
            {agent.detail && <small className="truncate">{agent.detail}</small>}
          </span>
          <span className={agent.attention ? "text-warning" : "text-muted-foreground"}>
            {agent.status}
          </span>
        </button>
      ))}
    </TvMenu>
  );
}
