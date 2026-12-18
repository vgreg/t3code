import { useEffect, useState } from "react";
import { useAllEnvironmentShellsBootstrapped } from "../../state/entities";
import { tvThreadStatus, tvThreadTileKey, type TvQueues } from "./tvHub.logic";

export function useTvNotice(queues: TvQueues, current: string | null) {
  const ready = useAllEnvironmentShellsBootstrapped();
  const woke = new Set(queues.woke);
  const attention = [
    ...queues.waiting,
    ...queues.woke,
    ...queues.active.filter((thread) => tvThreadStatus(thread) === "failed" && !woke.has(thread)),
  ];
  const events = attention.map((thread) =>
    JSON.stringify([
      tvThreadTileKey(thread),
      tvThreadStatus(thread),
      thread.source.pendingRuntimeRequest?.id,
      thread.snoozedUntil,
    ]),
  );
  const signature = ready ? events.join("\n") : null;
  const [previous, setPrevious] = useState(signature);
  const [latest, setLatest] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const thread = latest ? attention[events.indexOf(latest)] : undefined;
  if (latest && (!thread || tvThreadTileKey(thread) === current)) setLatest(null);
  if (previous !== signature) {
    setPrevious(signature);
    if (previous !== null && ready) {
      const known = new Set(previous.split("\n"));
      const next = events.find(
        (event, index) => !known.has(event) && tvThreadTileKey(attention[index]!) !== current,
      );
      if (next) {
        setLatest(next);
        setVisible(true);
      }
    }
  }
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- expire the banner without dropping its shortcut
  useEffect(() => {
    if (!latest) return;
    const timer = setTimeout(() => setVisible(false), 6500);
    return () => clearTimeout(timer);
  }, [latest]);
  return { thread, visible };
}
