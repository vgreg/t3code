import { useGT } from "gt-react";
import { useAtomValue } from "@effect/atom-react";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { GaugeIcon } from "lucide-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useComposerDraftModelState, type ComposerThreadTarget } from "../../composerDraftStore";
import { environmentPresentations } from "../../state/presentation";
import { useTvMode } from "../../tvMode";
import {
  resolveThreadDetailsLimits,
  resolveThreadHttpQuotas,
} from "../chat/ThreadDetailsUsage.logic";
import { getTriggerDisplayModelName } from "../chat/providerIconUtils";
import { tvGauge } from "./tvHub.logic";
import type { EnvironmentId } from "@t3tools/contracts";

export function TvUsageHud({
  thread,
  target,
  environmentId,
  now,
  onOpen,
  legend,
}: {
  thread: EnvironmentThreadShell | null;
  target: ComposerThreadTarget;
  environmentId: EnvironmentId;
  now: number;
  onOpen: () => void;
  legend: string;
}) {
  const gt = useGT();
  const { usageVisible = true } = useTvMode();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const config = presentations.get(environmentId)?.serverConfig;
  const draft = useComposerDraftModelState(target);
  const pick =
    draft.activeProvider && (!thread || draft.modelSelectionExplicit)
      ? draft.modelSelectionByProvider[draft.activeProvider]
      : null;
  const model = pick?.model ?? thread?.modelSelection.model ?? null;
  const instance =
    pick?.instanceId ??
    thread?.runtime?.providerInstanceId ??
    thread?.modelSelection.instanceId ??
    null;
  const provider = config?.providers.find((entry) => entry.instanceId === instance);
  const option = provider?.models.find((entry) => entry.slug === model);
  const modelLabel = option ? getTriggerDisplayModelName(option, provider?.driver) : model;
  const limits =
    usageVisible && config
      ? resolveThreadDetailsLimits(
          instance,
          model,
          config.providers,
          config.usageLimitSources ?? [],
          now,
        )
      : null;
  const native =
    limits?.kind === "pool"
      ? limits.windows
      : limits && !limitsNotice(limits.limits)
        ? limits.limits.windows
        : [];
  const windows = native.map((window) => ({ key: window.id, window }));
  if (usageVisible && config && windows.length < 2) {
    windows.push(...resolveThreadHttpQuotas(instance, config.usageLimitSources ?? []));
  }
  return (
    <button
      type="button"
      className="flex min-w-0 shrink-0 items-center gap-3 rounded-lg px-2 py-1 hover:bg-muted"
      aria-label={gt`Usage`}
      onClick={onOpen}
    >
      {usageVisible && modelLabel && (
        <span className="max-w-[18vw] truncate text-sm font-medium">{modelLabel}</span>
      )}
      {windows.length > 0 && (
        <span data-tv="gauges" aria-label={gt`Usage limits left`}>
          {windows.slice(0, 2).map(({ key, window }) => {
            const left = "members" in window ? window.remainingPercent : remainingPercent(window);
            const gauge = tvGauge(left);
            return (
              <span key={key} data-level={gauge.level}>
                <span className="max-w-[9vw] truncate">{window.label}</span>
                <span className="flex items-center justify-between gap-2 tabular-nums">
                  <span data-tv="cells" aria-hidden>
                    {Array.from({ length: gauge.cells }, (_, cell) => (
                      <i key={cell} data-full={cell < gauge.full ? "" : undefined} />
                    ))}
                  </span>
                  {Math.round(left)}%
                </span>
              </span>
            );
          })}
        </span>
      )}
      <GaugeIcon className="size-5 text-primary" />
      {legend && <kbd className="text-xs text-muted-foreground">{legend}</kbd>}
    </button>
  );
}
