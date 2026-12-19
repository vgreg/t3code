import { useMessages, msg } from "gt-react";
import { useTvMode } from "../../tvMode";
import { Kbd } from "../ui/kbd";
import { tvBindings, tvLabels, tvLegend } from "./tvControls";

export function TvDialogHints({
  modelPicker = false,
  canConfirm = true,
}: {
  modelPicker?: boolean;
  canConfirm?: boolean;
}) {
  const { hints = true, shortcuts, legends } = useTvMode();
  const resolve = useMessages();
  if (!hints) return null;
  const keys = tvBindings(shortcuts);
  const hintsToShow = modelPicker
    ? (["left", "right", "confirm", "back"] as const)
    : canConfirm
      ? (["confirm", "back"] as const)
      : (["back"] as const);
  return (
    <span
      data-tv="guide"
      className={
        modelPicker
          ? "flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t px-2 py-2 text-xs text-muted-foreground"
          : "ml-auto flex items-center gap-2 pr-8 text-xs text-muted-foreground"
      }
    >
      {hintsToShow.map((id) => (
        <span key={id} className="flex items-center gap-1">
          <Kbd>{tvLegend(keys, legends, id, resolve)}</Kbd>
          {resolve(
            id === "left" ? msg("Providers") : id === "right" ? tvLabels.effort : tvLabels[id],
          )}
        </span>
      ))}
    </span>
  );
}
