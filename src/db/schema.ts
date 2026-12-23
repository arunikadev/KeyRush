import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export type EventStatus = "LOBBY" | "ACTIVE" | "PAUSED" | "ENDED" | "REVEALED";
export type LeaderboardMode = "VISIBLE" | "FROZEN" | "HIDDEN";
export type AutoHideTargetMode = "FROZEN" | "HIDDEN";
export type LanguageCode = "id" | "en" | "code";
export type TextMode = "WORDS" | "QUOTE" | "CUSTOM";
export type AttemptStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "EXPIRED";

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  isCurrent: boolean("is_current").notNull().default(true),
  title: text("title").notNull().default("KeyRush Championship"),
  pinCode: text("pin_code"),
  status: text("status").$type<EventStatus>().notNull().default("LOBBY"),

  // Event session timer
  eventDurationSec: integer("event_duration_sec").notNull().default(600),
  startedAt: timestamp("started_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  pausedRemainingMs: integer("paused_remaining_ms"),

  // Typing test configuration
  testDurationSec: integer("test_duration_sec").notNull().default(30),
  language: text("language").$type<LanguageCode>().notNull().default("id"),
  textMode: text("text_mode").$type<TextMode>().notNull().default("WORDS"),
  customText: text("custom_text"),
  includePunctuation: boolean("include_punctuation").notNull().default(false),
  includeNumbers: boolean("include_numbers").notNull().default(false),
  sameSeedForAll: boolean("same_seed_for_all").notNull().default(true),
  wordSeed: integer("word_seed").notNull().default(2026),
  minAccuracy: integer("min_accuracy").notNull().default(80),
  maxAttempts: integer("max_attempts"),

  // Leaderboard visibility & auto-hide/freeze
  leaderboardMode: text("leaderboard_mode")
    .$type<LeaderboardMode>()
    .notNull()
    .default("VISIBLE"),
  frozenAt: timestamp("frozen_at", { withTimezone: true }),
  autoHideEnabled: boolean("auto_hide_enabled").notNull().default(true),
  autoHideMinutes: integer("auto_hide_minutes").notNull().default(2),
  autoHideTargetMode: text("auto_hide_target_mode")
    .$type<AutoHideTargetMode>()
    .notNull()
    .default("FROZEN"),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    identifier: text("identifier"),
    isDisqualified: boolean("is_disqualified").notNull().default(false),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("participants_event_normalized_name_idx").on(
      table.eventId,
      table.normalizedName
    ),
    index("participants_event_id_idx").on(table.eventId),
  ]
);

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<AttemptStatus>()
      .notNull()
      .default("IN_PROGRESS"),
    expectedWords: text("expected_words").notNull(),
    typedText: text("typed_text"),
    durationSec: integer("duration_sec").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),

    netWpm: doublePrecision("net_wpm").notNull().default(0),
    rawWpm: doublePrecision("raw_wpm").notNull().default(0),
    accuracy: doublePrecision("accuracy").notNull().default(0),
    consistency: doublePrecision("consistency").notNull().default(0),
    correctChars: integer("correct_chars").notNull().default(0),
    incorrectChars: integer("incorrect_chars").notNull().default(0),
    extraChars: integer("extra_chars").notNull().default(0),
    missedChars: integer("missed_chars").notNull().default(0),

    qualifiesForLeaderboard: boolean("qualifies_for_leaderboard")
      .notNull()
      .default(false),
    isSuspicious: boolean("is_suspicious").notNull().default(false),
    suspiciousReason: text("suspicious_reason"),
    isDeleted: boolean("is_deleted").notNull().default(false),
  },
  (table) => [
    index("attempts_event_status_submitted_idx").on(
      table.eventId,
      table.status,
      table.submittedAt
    ),
    index("attempts_participant_event_idx").on(
      table.participantId,
      table.eventId
    ),
  ]
);

export type EventRow = typeof events.$inferSelect;
export type NewEventRow = typeof events.$inferInsert;
export type ParticipantRow = typeof participants.$inferSelect;
export type AttemptRow = typeof attempts.$inferSelect;
