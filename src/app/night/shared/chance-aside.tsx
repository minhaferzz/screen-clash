"use client";

import { useGameBackend } from "./game-backend";
import { ShowSettingsCard } from "../spin/show-settings-card";
import { HouseRules } from "./house-rules";
import { KnockoutLog } from "./knockout-log";

/** The side column of a chance game: knocked out so far, House rules, Your show. */
export function ChanceAside({
  cycleId,
  noun,
  log,
  total,
  connected,
  emptyText,
  liveText,
  disabled,
  act,
  onUndo,
  rules,
}: {
  cycleId: number;
  /** The game in a sentence, e.g. "the potato" */
  noun: string;
  log: { id: number; round: number; title: string }[];
  total: number;
  connected: boolean;
  emptyText: string;
  liveText: string;
  disabled: boolean;
  /** Runs an action, showing its error */
  act: (run: () => Promise<{ error?: string }>) => void;
  /** Before an undo (forget rounds already shown) */
  onUndo?: () => void;
  /** The game's own house rules, if any */
  rules?: React.ReactNode;
}) {
  const { actions, navigate } = useGameBackend();
  return (
    <aside className="min-w-0 space-y-4 text-sm">
      <KnockoutLog
        log={log}
        total={total}
        connected={connected}
        emptyText={emptyText}
        liveText={liveText}
      />
      <HouseRules
        noun={noun}
        canUndo={log.length > 0}
        disabled={disabled}
        onUndo={() => {
          onUndo?.();
          act(() => actions.undoSpin(cycleId));
        }}
        onReset={() =>
          act(async () => {
            const out = await actions.resetRound(cycleId);
            if (!out.error) navigate("/night");
            return out;
          })
        }
      >
        {rules}
      </HouseRules>
      <ShowSettingsCard />
    </aside>
  );
}
