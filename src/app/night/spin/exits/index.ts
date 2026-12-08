import type { ExitProps } from "./kit";
import { Burn } from "./burn";
import { Shatter } from "./shatter";
import { Rejected } from "./rejected";
import { Projector } from "./projector";
import { Trapdoor } from "./trapdoor";
import { Anvil } from "./anvil";
import { Abducted } from "./abducted";
import { Sniped } from "./sniped";
import { Guillotine } from "./guillotine";
import { Dynamite } from "./dynamite";
import { Uppercut } from "./uppercut";
import { Freeze } from "./freeze";
import { Fireball } from "./fireball";
import { GroundPound } from "./ground-pound";
import { GameOver } from "./game-over";
import { ShotDown } from "./shot-down";
import { Glitch } from "./glitch";
import { Bricks } from "./bricks";
import { Throw } from "./throw";

/**
 * Every knockout exit, by the name the server picks (VARIANTS in night/actions.ts).
 * To add one: write a component in its own file here, register it below, add its name to
 * VARIANTS, and give it a banner line (EXIT_LINES) and a sound (sfx) in the spinner.
 */
export const EXITS = {
  burn: Burn,
  shatter: Shatter,
  rejected: Rejected,
  projector: Projector,
  trapdoor: Trapdoor,
  anvil: Anvil,
  abducted: Abducted,
  sniped: Sniped,
  guillotine: Guillotine,
  dynamite: Dynamite,
  uppercut: Uppercut,
  freeze: Freeze,
  fireball: Fireball,
  groundpound: GroundPound,
  gameover: GameOver,
  shotdown: ShotDown,
  glitch: Glitch,
  bricks: Bricks,
  throw: Throw,
} satisfies Record<string, (props: ExitProps) => React.ReactNode>;

export type ExitVariant = keyof typeof EXITS;

/**
 * Draw the exit for a variant name; unknown names (say, from an older server) get the throw.
 * Exits hold no state, so they're called as plain functions.
 */
export function drawExit(variant: string, props: ExitProps) {
  const exit = (EXITS as Record<string, (props: ExitProps) => React.ReactNode>)[variant] ?? Throw;
  return exit(props);
}
