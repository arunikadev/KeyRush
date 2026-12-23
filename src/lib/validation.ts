import { z } from "zod";

export const joinParticipantSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(32, "Nama maksimal 32 karakter."),
  identifier: z
    .string()
    .trim()
    .max(32, "Identitas (NIM/Divisi) maksimal 32 karakter.")
    .optional()
    .or(z.literal("")),
  pinCode: z
    .string()
    .trim()
    .max(12)
    .optional()
    .or(z.literal("")),
});

export const submitAttemptSchema = z.object({
  attemptId: z.string().uuid("ID percobaan tidak valid."),
  typedText: z.string().max(10_000),
  keystrokesTotal: z.number().int().min(0).max(50_000).optional(),
  keystrokesCorrect: z.number().int().min(0).max(50_000).optional(),
  wpmBuckets: z.array(z.number().min(0).max(600)).max(600).optional(),
});

export const adminLoginSchema = z.object({
  password: z.string().min(1, "Password wajib diisi."),
});

export const updateEventConfigSchema = z.object({
  title: z.string().trim().min(2).max(80).optional(),
  pinCode: z
    .string()
    .trim()
    .max(6)
    .regex(/^[0-9]*$/, "PIN harus berupa angka 4-6 digit atau kosong.")
    .nullable()
    .optional(),
  eventDurationSec: z.number().int().min(30).max(14_400).optional(),
  testDurationSec: z.number().int().min(5).max(300).optional(),
  language: z.enum(["id", "en", "code"]).optional(),
  textMode: z.enum(["WORDS", "QUOTE", "CUSTOM"]).optional(),
  customText: z.string().max(5000).nullable().optional(),
  includePunctuation: z.boolean().optional(),
  includeNumbers: z.boolean().optional(),
  sameSeedForAll: z.boolean().optional(),
  wordSeed: z.number().int().min(1).max(999_999_999).optional(),
  minAccuracy: z.number().int().min(0).max(100).optional(),
  maxAttempts: z.number().int().min(1).max(100).nullable().optional(),
  autoHideEnabled: z.boolean().optional(),
  autoHideMinutes: z.number().int().min(1).max(60).optional(),
  autoHideTargetMode: z.enum(["FROZEN", "HIDDEN"]).optional(),
});

export const eventControlSchema = z.object({
  action: z.enum([
    "START",
    "PAUSE",
    "RESUME",
    "EXTEND",
    "END",
    "REVEAL",
    "RESET_NEW_SESSION",
  ]),
  deltaSec: z.number().int().min(10).max(3600).optional(),
});

export const updateVisibilitySchema = z.object({
  leaderboardMode: z.enum(["VISIBLE", "FROZEN", "HIDDEN"]).optional(),
  autoHideEnabled: z.boolean().optional(),
  autoHideMinutes: z.number().int().min(1).max(60).optional(),
  autoHideTargetMode: z.enum(["FROZEN", "HIDDEN"]).optional(),
});

export const moderateParticipantSchema = z.object({
  isDisqualified: z.boolean(),
});
