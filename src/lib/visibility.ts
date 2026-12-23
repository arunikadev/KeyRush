import type {
  AutoHideTargetMode,
  EventStatus,
  LeaderboardMode,
} from "@/db/schema";

export interface EventVisibilityInput {
  status: EventStatus;
  endsAt: Date | null;
  pausedRemainingMs: number | null;
  leaderboardMode: LeaderboardMode;
  frozenAt: Date | null;
  autoHideEnabled: boolean;
  autoHideMinutes: number;
  autoHideTargetMode: AutoHideTargetMode;
}

export interface EffectiveVisibilityResult {
  effectiveVisibility: LeaderboardMode;
  effectiveFrozenAt: Date | null;
  triggeredByAuto: boolean;
}

export function shouldAutoEndEvent(
  event: Pick<EventVisibilityInput, "status" | "endsAt">,
  now: Date = new Date()
): boolean {
  return (
    event.status === "ACTIVE" &&
    event.endsAt !== null &&
    now.getTime() >= event.endsAt.getTime()
  );
}

export function computeEffectiveVisibility(
  event: EventVisibilityInput,
  now: Date = new Date()
): EffectiveVisibilityResult {
  // Final reveal always makes leaderboard fully visible
  if (event.status === "REVEALED") {
    return {
      effectiveVisibility: "VISIBLE",
      effectiveFrozenAt: null,
      triggeredByAuto: false,
    };
  }

  // Explicit manual Admin override wins
  if (event.leaderboardMode === "HIDDEN") {
    return {
      effectiveVisibility: "HIDDEN",
      effectiveFrozenAt: null,
      triggeredByAuto: false,
    };
  }

  if (event.leaderboardMode === "FROZEN") {
    return {
      effectiveVisibility: "FROZEN",
      effectiveFrozenAt: event.frozenAt ?? now,
      triggeredByAuto: false,
    };
  }

  // Deterministic auto-hide / auto-freeze trigger during final X minutes
  if (
    event.autoHideEnabled &&
    event.autoHideMinutes > 0 &&
    (event.status === "ACTIVE" ||
      event.status === "PAUSED" ||
      event.status === "ENDED")
  ) {
    const windowMs = event.autoHideMinutes * 60_000;

    if (event.status === "PAUSED") {
      if (
        event.pausedRemainingMs !== null &&
        event.pausedRemainingMs <= windowMs
      ) {
        return {
          effectiveVisibility: event.autoHideTargetMode,
          effectiveFrozenAt:
            event.autoHideTargetMode === "FROZEN"
              ? event.frozenAt ?? now
              : null,
          triggeredByAuto: true,
        };
      }
    } else if (event.endsAt) {
      const autoTriggerAt = new Date(event.endsAt.getTime() - windowMs);
      if (now.getTime() >= autoTriggerAt.getTime()) {
        return {
          effectiveVisibility: event.autoHideTargetMode,
          effectiveFrozenAt:
            event.autoHideTargetMode === "FROZEN" ? autoTriggerAt : null,
          triggeredByAuto: true,
        };
      }
    }
  }

  return {
    effectiveVisibility: "VISIBLE",
    effectiveFrozenAt: null,
    triggeredByAuto: false,
  };
}
