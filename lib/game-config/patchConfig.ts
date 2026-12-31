// Hand-editable tuning config for the v-Next feature patch.
// Unlike generated.ts (which is regenerated from game-config/game-config.xlsx),
// this file is safe to edit directly. Values here can be migrated into the
// spreadsheet + tools/sync-game-config-from-spreadsheet.py later.

// How a single buildup game of the attack fakeout presents itself. Rolled
// fresh for every buildup game, so a cycle is a random mix of the two.
export type FakeoutPresentation = "dialogue" | "chanceReveal";

// Declared here rather than imported from fakeoutChanceRevealStore: that store
// reads this config, so importing back would close a dependency cycle.
export type ChanceRevealColorName = "blue" | "green" | "red";

// Fake presentations on a plain miss draw (owner 2026-12-14). The cardOpen*
// kinds are pre-rendered cuts per character; see missFakeStore.ts for which
// ones exist.
export type MissFakeKind =
  | "enemyCamera"
  | "allyCamera"
  | "cardOpenEmpty"
  | "cardOpenShatter"
  | "cardOpenNoCard"
  | "cardOpenWeaponShatter";

// Hand-tuned card odds, written the way the odds sheet reads them: "1 in N".
//
// Empty is deliberately absent -- it is the remainder, and is what these seven
// leave behind (currently 66.7%). Bar is pinned to zero rather than left out:
// the Bar OUTCOME is not supposed to come from this lottery at all (triple and
// fake BAR are their own flags in resultLottery), and zeroing it here keeps the
// seven figures below exact instead of inflating them by the ~0.27% that Bar
// would otherwise take and hand back when it is filtered.
const CARD_ODDS: Record<string, number> = {
  Attack: 12,
  Reply: 9,
  Coin: 15,
  Defense: 18,
  SingleChance: 91,
  DoubleChance: 256,
  TripleChance: 800,
};

function cardOddsPins(odds: Record<string, number>): Record<string, number> {
  return {
    ...Object.fromEntries(
      Object.entries(odds).map(([result, oneInN]) => [result, 1 / oneInN])
    ),
    Bar: 0,
  };
}

export const patchConfig = {
  // Gacha pull odds (%) by rarity. Editable in /admin; overrides the
  // spreadsheet-generated rarityRates when present.
  gachaOdds: { R: 60, SR: 25, SSR: 10, UR: 5 } as Record<string, number>,

  economy: {
    // Cost of the NEXT draw, keyed by the PREVIOUS game's outcome.
    drawCosts: {
      normal: 3,
      afterReply: 0,
      afterChance: 1,
      afterBar: 0,
    },
  },

  // Effects owned by the three table-card symbols during normal battle.
  tableCards: {
    // Exactly one Chance card may queue a separate points reveal.
    chancePointsWinRate: 0.4,
    // A Chance card in the marked target socket adds this many percentage
    // points to the normal 30%-per-Chance attack attempt.
    chanceTargetAttackBonus: 30,
    // Only Coin / Coin / Coin pays, and this is the total combination reward.
    tripleCoinPoints: 15,
  },

  // Feature 1: attack-attempt chance (%) when the target slot is Empty,
  // keyed by the rarity of the player's currently-active battle card.
  emptySlotAttack: {
    ratesByTier: { R: 10, SR: 20, SSR: 30, UR: 40 } as Record<string, number>,
  },

  // The W RATE printed on each player card. An Attack symbol on the target
  // rolls this full rate; an Attack symbol away from the target rolls half.
  // Every character owns its value independently; rarity never supplies a
  // fallback. UR3 is the one variable card and rolls once per battle round.
  playerWinRate: {
    ratesByCard: {
      R1: 10,
      R2: 15,
      R3: 15,
      R4: 5,
      SR1: 40,
      SR2: 25,
      SR3: 20,
      SR4: 30,
      SSR1: 80,
      SSR2: 50,
      SSR3: 60,
      SSR4: 90,
      UR1: 100,
      UR2: 70,
    } as Record<string, number>,
    variableByCard: {
      UR3: { min: 66, max: 89 },
    } as Record<string, { min: number; max: number }>,
  },

  // The two "fatal" windows, both counted in draws.
  //
  // enemyWindowTurns: once the enemy's attack counter empties, the player has
  //   this many draws to escape. Escaping (counter or reset) means surviving
  //   and refilling the enemy's counter; failing kills the active card. The
  //   escape symbols themselves are still read in BattlePixiStage.
  // playerWindowGames: after the player lands an attack, this many draws to
  //   hit again and finish the enemy off.
  fatalMode: {
    enemyWindowTurns: 3,
    playerWindowGames: 4,
  },

  // Feature 2: the attack fakeout cycle.
  //
  // A presented attack attempt always arms the same shape: `buildupGames`
  // games of tension, then one payoff game. The payoff game starts the
  // electricity struggle on the draw click and names the winner on the third
  // flip — so the player has the whole cycle to overturn a predetermined miss.
  //
  // There is no longer an outer "which cycle shape" lottery. The only roll is
  // per buildup game: does this game show dialogue, or the chance reveal
  // visual. It is re-rolled every game and cleared on the next draw.
  fakeout: {
    buildupGames: 3,
    presentations: [
      { presentation: "dialogue" as FakeoutPresentation, weight: 50 },
      { presentation: "chanceReveal" as FakeoutPresentation, weight: 50 },
    ],
    // Share of games that start an attack attempt which show it as the
    // card-open cut turning to CHANCE. PROVISIONAL (2026-12-28).
    chanceOpenOnAttempt: 0.5,
    chanceRevealColors: {
      win: { blue: 10, green: 30, red: 60 },
      lose: { blue: 65, green: 30, red: 5 },
    },

    // Characters/colours that actually have authored two-layer frames. The
    // reveal is never attempted outside this list -- without the gate an
    // unauthored card fires ~180 requests that all 404. There is no fallback
    // presentation, so an uncovered pair simply shows nothing.
    // Extend as frame sequences are delivered.
    chanceRevealComposite: {
      characters: ["UR3"] as string[],
      colors: ["blue"] as ChanceRevealColorName[],
    },

    // Test aid: pins the reveal to the one character/colour pair that has
    // artwork, so it plays regardless of which card is actually active.
    // Off by default -- the real card + colour lottery applies. Flip to true
    // to preview the reveal without needing a UR3 card in hand.
    chanceRevealTest: {
      enabled: false,
      forceCharacter: "UR3",
      forceColor: "blue" as ChanceRevealColorName,
    },
  },

  // Miss-draw fakes (owner 2026-12-14: "ハズレ目時が虚無"). A plain miss -- no
  // attack attempt, no fakeout cycle, no Fatal / enemy attack mode, no
  // predetermined defeat -- plays one fake presentation at `chance`. It is pure
  // presentation and decides nothing.
  //   enemyCamera / allyCamera: the dialogue close-up; a white line is shown
  //     at `cameraLineChance`, otherwise the camera moves in silently.
  //   cardOpen*: the card-open cut (R1 only so far). Kinds whose cut has not
  //     been rendered for the active card drop out of the roll.
  // Timing (owner 2026-12-14): like a pachislot, a camera fake fires at lever-on
  // (the draw press) at `cameraAtLeverChance`, otherwise on the first flip. A
  // card-open cut starts at lever-on and holds the card face down until the
  // third flip, which opens it.
  //
  // PROVISIONAL (owner 2026-12-14, not yet confirmed): the enemy's defense
  // challenge cut on the payoff game's lever. levelWeights are the odds of
  // showing 1..5 lit card icons, split by the already-decided outcome.
  defenseChallenge: {
    levelWeights: {
      win: [5, 10, 25, 35, 25],
      lose: [35, 30, 22, 10, 3],
    },
  },

  missFake: {
    chance: 0.3,
    cameraLineChance: 0.5,
    cameraAtLeverChance: 0.5,
    weights: {
      enemyCamera: 25,
      allyCamera: 25,
      cardOpenEmpty: 20,
      cardOpenShatter: 10,
      cardOpenNoCard: 10,
      cardOpenWeaponShatter: 10,
    } as Record<MissFakeKind, number>,
  },

  // Bonus grade. Rolled once, at the opening draw, and it decides both which
  // opening video plays and what the bonus is:
  //   regular  -> 5/5 classic bonus
  //   super    -> 7/7 classic bonus
  //   superMax -> nested loop bonus, delivered via the freeze
  //
  // Drawing a Chance card in the opening hand is the "bonus chance": it takes
  // the regular bonus off the table, so the player is guaranteed at least a
  // super. Weights are relative, not percentages.
  bonusType: {
    base: { regular: 6, super: 3, superMax: 1 },
    withBonusChance: { super: 7, superMax: 3 },
    regularGames: 5,
    superGames: 7,

    // Freeze: how superMax is delivered. A regular/super opening starts
    // playing, the freeze cuts in partway through, and the super-max opening
    // follows it.
    //
    // The cut lands at any random point after minMs. There is no fixed upper
    // bound — the ceiling is whatever the running clip actually allows, which
    // is its duration minus the tail guard. That matters because the two
    // openings are different lengths (regular 11.6s, super 15.5s), so a fixed
    // ceiling would either never fire on the short one or waste the long one.
    freeze: {
      minMs: 4000,
      // Never cut in this close to the end; the freeze needs room to read.
      tailGuardMs: 1200,
    },
  },

  // Feature 3: resurrection (reversal) reveal for hidden wins on the "none" path.
  // OFF: the glitch visual read as cheap and players could not tell what had
  // triggered it. With this off a hidden win simply resolves as a normal win
  // on the spot (Attack Success -> Fatal Mode) instead of being hidden and
  // revealed a game later. The code is kept so a better version can be built.
  resurrection: {
    enabled: false,
    revealDelayMs: 1200,
  },

  // Feature 4: nested loop bonus (runs alongside the classic bonus).
  nestedBonus: {
    // % chance the nested bonus is chosen over the classic one when a bonus starts.
    selectionShare: 50,
    mainLoopGames: 10,
    nestedLoopGames: 3,
    // Outcomes that drop the main loop into the nested loop.
    triggerOutcomes: [
      "Reply",
      "Attack",
      "Defense",
      "Coin",
      "Bar",
      "SingleChance",
      "DoubleChance",
      "TripleChance",
    ] as string[],
    nestedMinPoints: 20,
    // Reward table when a Chance card appears inside the nested loop.
    nestedChanceTable: [
      { points: 50, weight: 80 },
      { points: 100, weight: 10 },
      { points: 200, weight: 7 },
      { points: 300, weight: 3 },
    ],
  },

  // Bonus "BAR" reset mechanic (classic bonus). Each bonus game rolls:
  //   realResetChance → BAR/BAR/BAR: a genuine reset (games back to 5)
  //   fakeChance      → BAR/BAR/EMPTY: a fakeout that pays fakePoints instead
  //   otherwise       → a normal bonus reward (no bar shown)
  // A left-arrow + BAR indicator animates on both bar events to build the
  // "reset chance" tension while the cards flip.
  //
  // There is no resetGamesTo lever any more: a reset restores the bonus to the
  // length it was won with (7G back to 7/7, 5G back to 5/5). The old fixed 5
  // quietly shortened every 7G bonus that hit a reset.
  barReset: {
    realResetChance: 1 / 7,
    fakeChance: 1 / 5,
    fakePoints: 20,
  },

  // PROVISIONAL (owner 2026-12-15): the aura on the ally's summoned weapon
  // (AllySummonCut). It starts white and can rise on each of the three table
  // flips: white -> blue -> green -> red. Like the other expectancy colours it
  // is rolled after the outcome (`win` = the attack lands), so a hotter final
  // colour means a likelier hit; red is near-certain. The rises are spread over
  // the flips at random (any flip may carry one). A flip that jumps two steps
  // at once is rare and almost always a win. Relative weights / chances.
  allySummonAura: {
    finalWeights: {
      win: { white: 5, blue: 15, green: 30, red: 50 },
      lose: { white: 45, blue: 35, green: 17, red: 3 },
    },
    // Chance that one flip carries two steps (only when the final is green or red).
    doubleStepChance: { win: 0.4, lose: 0.03 },
  },

  // PROVISIONAL (owner 2026-12-29): SOLAR CANNON!! has two titles. The gold one means a
  // CONFIRMED hit, so it is only ever rolled on a win (rollAllySummonConfirmed); every other
  // showing, win or lose, gets the ordinary silver/blue one. The share of wins is adjustable.
  allySummonConfirmedTitle: { winChance: 0.25 },

  // Treasure-chest bonus (owner 2026-12-13): each ordinary classic-bonus game
  // is the ally attacking a chest. The hand still decides what is inside
  // (bonusRewards: Attack 20 / Defense 30 / Reply 50 / Chance 100, unchanged);
  // the chest then opens and pays that, or stays shut and pays 0 (owner chose
  // "0 points" and "contents unchanged", so a bonus pays less on average).
  // BAR reset / fake games and the super-max nested loop are not chests.
  bonusChest: {
    // Owner decision 2026-12-15: 60% of chests open.
    openRate: 0.6,
    // Expectancy: the colour of the attack slash. Rolled after the outcome, so
    // a hotter colour means the chest is more likely to open. Relative weights.
    toneWeights: {
      open: { white: 2, blue: 3, green: 3, red: 2, rainbow: 0.5 },
      shut: { white: 6, blue: 3, green: 1, red: 0.3, rainbow: 0 },
    },
  },

  // Feature 6: post-bonus collection (pick-me) phase.
  // Picks are finite, so running low is the tension. Cards that pay AND grant a
  // pick are the relief; the deliberate cost of that generosity is a higher
  // EMPTY count. `empty` is therefore the main lever for how long a run lasts.
  collection: {
    gridSize: 12,
    // Accepted 600P prototype table. Real bonus values scale these weights to
    // the amount won in the preceding bonus, preserving the tested pacing.
    baseCap: 600,
    standardPointValues: [80, 90, 100, 110, 120, 130, 140, 150, 160, 170] as number[],
    standardPickBonuses: [1, 1, 1, 1, 2, 2, 0, 0, 0, 1] as number[],
    standardEmptyCards: 1,
    extraPointValues: [100, 120, 140, 160, 180, 200] as number[],
    extraPickBonuses: [1, 0, 0, 0, 1, 1] as number[],
    extraEmptyCards: 5,
    chanceCards: 1,
    roundingUnit: 100,
    chanceMultiplier: 2,
    initialFlips: 3,
  },

  // Feature 9: daily-rotating gacha + simulated community stats.
  dailyGacha: {
    activeCardsPerDay: 7,
    communitySim: { basePulls: 400, variance: 0.35 },
  },

  // Feature 10: gift box.
  giftBox: {
    adRewardPoints: 100,
    milestones: [
      { id: "games-50", games: 50, points: 200, title: "50 Games Played" },
      { id: "games-200", games: 200, points: 500, title: "200 Games Played" },
    ],
  },

  // Daily claim (existing TopBar button). Real lever is the point_settings
  // rows member_daily_points / guest_daily_points (editable in /admin);
  // these are the code fallbacks when those rows are absent.
  dailyClaim: { memberDaily: 200, guestDaily: 200 },

  // Starting stake for a battle run. Applied as a floor (top up to this when
  // below it), never as a repeatable grant -- see resetBattleRun.
  battleStart: { minimumPoints: 100 },

  // Feature 8: shop foundation. Redeeming stays disabled until the points
  // economy has been test-run (admin can flip enabled to 1/true).
  shop: {
    enabled: false as boolean | number,
    items: [
      {
        id: "pull-ticket-1",
        title: "Single Pull Ticket",
        desc: "One free gacha pull.",
        cost: 100,
      },
      {
        id: "pull-ticket-10",
        title: "10 Pull Ticket",
        desc: "A full 10-pull, at a discount.",
        cost: 900,
      },
      {
        id: "bgm-pack",
        title: "Bonus BGM Pack",
        desc: "Unlocks extra background tracks.",
        cost: 300,
      },
    ],
  },

  // Battle cabinet (v8 shell): Pixi table layout overrides, applied only in
  // cabinet mode. Units are Pixi canvas px (1200x500 stage, displayed at
  // scale .82 inside the table glass). Values are chosen so the card stack
  // matches the disk exit pocket and cards land on the three recessed bays in
  // the premium table plate.
  cabinetTable: {
    CARD_SCALE: 0.22,
    CARD_START_X: 132,
    CARD_START_Y: 189, // aligned with the disk exit gate row
    CARD_END_X: 313,
    CARD_END_Y: 189,
    SLOT1_X: 285,
    SLOT1_Y: 237,
    SLOT2_X: 600,
    SLOT2_Y: 237,
    SLOT3_X: 915,
    SLOT3_Y: 237,
  },

  // Slot-machine reel mechanics layered over the three-card table.
  // Presentation only — none of this touches the outcome lottery. The hand is
  // already decided by resultLottery before a single card is flipped; these
  // rules only change how that decided hand is delivered to the player.
  reelMechanics: {
    // Combination flash, fired as the completing card settles.
    //
    // The table reads as circuitry that has just electrically detected the
    // cards. Once all three are down, thin digital traces escape from the
    // bottom edge of each card and snake outward across the table in
    // right-angle steps, the way a current runs through a printed board.
    //
    // The table is split into three sections, one per card — three reels in
    // slot terms — and each section's card emits its own traces. Everything is
    // drawn on the table's perspective plane, so the traces foreshorten with
    // the table and stay inside the glass.
    flash: {
      enabled: true,
      // Symbols that pay a flash when all three match.
      tripleSymbols: ["Coin", "Bar", "Defense", "Reply"] as string[],
      // Attack landing on the target slot flashes too.
      attackOnTarget: true,
      // Chance flashes, brightness scaling with how many landed.
      chance: true,
      // Total run time of the trace burst.
      holdMs: 1250,
      // Fired this long after the last card settles, so it lands together with
      // the existing shine sweep rather than as a separate beat.
      startDelayMs: 460,

      trace: {
        // Traces emitted per card. Three sections x this many.
        // Read together with widthPx: the burst is meant to look like fine
        // etched circuitry, so it is many hair-thin lines rather than a few
        // heavy ones.
        perCard: 11,
        // Right-angle turns per trace (min, max).
        segments: [5, 10] as [number, number],
        // Step sizes as a fraction of the table, per straight run.
        // Long runs, so a trace reaches the far side of the table rather
        // than knotting up beside its own card.
        stepAcross: [0.1, 0.46] as [number, number],
        stepToward: [0.1, 0.4] as [number, number],
        // Line weight in stage px (min, max).
        // Hairlines: the brightness comes from the glow drawn under each
        // one, not from the weight of the line itself.
        widthPx: [0.2, 0.42] as [number, number],
        // Every corner snaps to this lattice (columns across, rows down the
        // table), so runs share tracks like a machined board instead of each
        // wandering on its own.
        lattice: [40, 22] as [number, number],
        // Straight pulses that cross the whole table edge to edge along the
        // lattice, on top of the traces leaving the cards.
        rails: 8,
        // Glow under each hairline: width as a multiple of the line, and alpha.
        glowWidth: 9,
        glowAlpha: 0.2,
        // Far limit of the trace field, in normalised table space (v=0 is the
        // top of the Pixi plane, which sits ABOVE the table artwork -- the
        // felt does not start until further down). Traces used to be allowed
        // up to v=0.02 and so ran off the top of the table into the cabinet.
        // Card bays begin at v≈0.22, so this keeps the field on the felt with
        // a little room above the cards. Raise it if any still escape.
        // 0.16 left the strip of felt above the cards dark; 0.09 reaches it.
        minV: 0.09,
        // Length of the bright travelling tail, as a fraction of the path.
        // Short: a pulse running along its track, not a line left behind it.
        tailFraction: 0.14,
      },
    },

    // Tenpai: two shown cards match, so the one still face down can
    // complete the line. Raises the REACH text only — the flip is never held
    // back, and the player can turn the last card whenever they like.
    tenpai: {
      enabled: true,
    },
  },

  eventLog: { maxEvents: 2000 },

  // Testing aids. forceFakeoutPresentation pins every buildup game to one
  // presentation instead of rolling dialogue/chanceReveal per game.
  debug: {
    forceFakeoutPresentation: null as FakeoutPresentation | null,

    // Pins every plain miss draw to one miss fake (and fires it every time).
    // null = the normal missFake roll.
    forceMissFake: null as MissFakeKind | null,

    // Development builds only: this share of ordinary draws is replaced by
    // an Attack card sitting on the target slot, so that presentation can be
    // reviewed without waiting for it. 0 = off. Never applied in production.
    devAttackOnTargetRate: 0, // owner 2026-12-12: off (was 1 / 3)

    // Development builds only (owner 2026-11-29, temporary): the first main
    // draw after each page load is a single Chance card on the target slot,
    // to review the chance-on-target table effect. false = off (owner 2026-12-12: turned off).
    devFirstDrawChanceOnTarget: false,

    // Pins a battle outcome to a fixed probability (0-1), overriding the
    // spreadsheet odds. Every other outcome keeps its relative odds and shares
    // whatever probability is left, so the distribution still sums to 1.
    // Empty = spreadsheet values. Testing aid only; leave empty for release.
    // Example: { SingleChance: 0.5 } to exercise the chance reward quickly.
    //
    // The live card odds. Every outcome the player can draw is pinned here, so
    // the spreadsheet's own shares are fully overridden and only Empty is left
    // to absorb the remainder. See CARD_ODDS at the top of this file for the
    // figures and why Bar sits at zero.
    //
    // Migrate into game-config.xlsx before release: a pin is still an override.
    forceResultProbability: cardOddsPins(CARD_ODDS) as Record<string, number>,
  },
};

// ---------------------------------------------------------------------------
// Runtime overrides (admin page). The admin panel writes a JSON patch to
// localStorage; on load we deep-merge it onto the live patchConfig object.
// Because every consumer imports the same object by reference and reads its
// fields at call time, edits take effect without a code change.
// ---------------------------------------------------------------------------

const OVERRIDES_KEY = "patch_config_overrides";

type DeepPartial<T> = { [K in keyof T]?: DeepPartial<T[K]> };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>
) {
  for (const key of Object.keys(source)) {
    const sourceValue = source[key];
    const targetValue = target[key];
    if (isPlainObject(sourceValue) && isPlainObject(targetValue)) {
      deepMerge(targetValue, sourceValue);
    } else {
      target[key] = sourceValue;
    }
  }
}

export function getPatchConfigOverrides(): DeepPartial<typeof patchConfig> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(OVERRIDES_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * deepMerge can add and change keys but never delete them, which is wrong for
 * the outcome pins: that object is a dictionary the admin owns wholesale, and
 * un-pinning an outcome means removing its key. Merging an override that omits
 * it would silently leave the old pin (or the code default) in place, so the
 * pins are assigned outright whenever the overrides carry them.
 */
function applyOverrides(overrides: DeepPartial<typeof patchConfig>) {
  deepMerge(patchConfig as Record<string, unknown>, overrides as Record<string, unknown>);

  const pins = overrides?.debug?.forceResultProbability;

  if (pins) {
    patchConfig.debug.forceResultProbability = {
      ...(pins as Record<string, number>),
    };
  }
}

/** Merge stored overrides onto the live config. Runs once on module load. */
export function hydratePatchConfig() {
  applyOverrides(getPatchConfigOverrides());
}

/** Persist overrides and apply them to the live config immediately. */
export function savePatchConfigOverrides(
  overrides: DeepPartial<typeof patchConfig>
) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
  applyOverrides(overrides);
}

export function clearPatchConfigOverrides() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(OVERRIDES_KEY);
}

hydratePatchConfig();
