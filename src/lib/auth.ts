import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "kr_admin";
export const PARTICIPANT_COOKIE = "kr_participant";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "keyrush-dev-fallback-secret-change-in-env";
  return new TextEncoder().encode(secret);
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "keyrush-admin";
}

export async function signAdminToken(): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecretKey());
}

export async function verifyAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE)?.value;
    if (!token) return false;
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.role === "admin";
  } catch {
    return false;
  }
}

export interface ParticipantSessionPayload {
  participantId: string;
  eventId: string;
  displayName: string;
}

export async function signParticipantToken(
  payload: ParticipantSessionPayload
): Promise<string> {
  return new SignJWT({
    role: "participant",
    participantId: payload.participantId,
    eventId: payload.eventId,
    displayName: payload.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecretKey());
}

export async function verifyParticipantSession(): Promise<ParticipantSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      payload.role !== "participant" ||
      typeof payload.participantId !== "string" ||
      typeof payload.eventId !== "string" ||
      typeof payload.displayName !== "string"
    ) {
      return null;
    }
    return {
      participantId: payload.participantId,
      eventId: payload.eventId,
      displayName: payload.displayName,
    };
  } catch {
    return null;
  }
}

export function buildCookieOptions(maxAgeSec = 60 * 60 * 24) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
  };
}
