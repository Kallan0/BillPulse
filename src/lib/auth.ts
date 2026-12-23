import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "./supabase";

export const SESSION_COOKIE_NAME = "billpulse_session";
const USERS_FILE = path.join(process.cwd(), ".billpulse-users.json");

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  workspace_name: string;
  mcp_token: string;
  mcp_connected: boolean;
  created_at: string;
}

interface StoredUser {
  id: string;
  email: string;
  name: string;
  workspace_name: string;
  password_hash: string;
  mcp_connected_at?: string | null;
  created_at: string;
}

const globalForUsers = globalThis as unknown as {
  __billpulseUsers?: StoredUser[];
  __billpulseUserCache?: Map<string, { user: AuthUser; expiresAt: number }>;
};

const USER_CACHE_TTL_MS = 30_000;

function getUserCache(): Map<string, { user: AuthUser; expiresAt: number }> {
  if (!globalForUsers.__billpulseUserCache) {
    globalForUsers.__billpulseUserCache = new Map();
  }
  return globalForUsers.__billpulseUserCache;
}

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    crypto
      .createHash("sha256")
      .update(`billpulse-local:${process.cwd()}`)
      .digest("hex")
  );
}

function deriveMcpToken(userId: string): string {
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`mcp:${userId}`)
    .digest("hex");
  return `${userId}.${sig}`;
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspace_name: user.workspace_name,
    mcp_token: deriveMcpToken(user.id),
    mcp_connected: Boolean(user.mcp_connected_at),
    created_at: user.created_at,
  };
}

function loadLocalUsers(): StoredUser[] {
  if (globalForUsers.__billpulseUsers) {
    return globalForUsers.__billpulseUsers;
  }
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, "utf8");
      const parsed = JSON.parse(raw) as StoredUser[];
      if (Array.isArray(parsed)) {
        globalForUsers.__billpulseUsers = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to empty array if file is unreadable
  }
  globalForUsers.__billpulseUsers = [];
  return [];
}

function saveLocalUsers(users: StoredUser[]): void {
  globalForUsers.__billpulseUsers = users;
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
  } catch {
    // Ignore write failures in read-only environments
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function signSessionToken(user: AuthUser): string {
  const payload = {
    user,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as { user?: AuthUser; exp?: number };
    if (!decoded.user || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.user;
  } catch {
    return null;
  }
}

export async function signUpUser(input: {
  name: string;
  email: string;
  password: string;
  workspace_name?: string;
}): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const workspace_name = input.workspace_name?.trim() || `${name}'s Workspace`;
  const password_hash = hashPassword(input.password);

  if (supabaseAdmin) {
    const { data: existing, error: lookupErr } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (lookupErr) {
      throw new Error(`Database error: ${lookupErr.message}`);
    }
    if (existing) {
      throw new Error("An account with this email already exists");
    }

    const { data: created, error: insertErr } = await supabaseAdmin
      .from("users")
      .insert({
        email,
        name,
        workspace_name,
        password_hash,
      })
      .select(
        "id, email, name, workspace_name, password_hash, mcp_connected_at, created_at"
      )
      .single();

    if (insertErr || !created) {
      throw new Error(insertErr?.message || "Failed to create account");
    }

    return toPublicUser(created as StoredUser);
  }

  const users = loadLocalUsers();
  if (users.some((u) => u.email === email)) {
    throw new Error("An account with this email already exists");
  }

  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    email,
    name,
    workspace_name,
    password_hash,
    created_at: new Date().toISOString(),
  };

  saveLocalUsers([...users, newUser]);
  return toPublicUser(newUser);
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();

  if (supabaseAdmin) {
    const { data: found, error } = await supabaseAdmin
      .from("users")
      .select(
        "id, email, name, workspace_name, password_hash, mcp_connected_at, created_at"
      )
      .eq("email", email)
      .maybeSingle();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    if (!found || !verifyPassword(input.password, found.password_hash)) {
      throw new Error("Invalid email or password");
    }

    return toPublicUser(found as StoredUser);
  }

  const users = loadLocalUsers();
  const found = users.find((u) => u.email === email);
  if (!found || !verifyPassword(input.password, found.password_hash)) {
    throw new Error("Invalid email or password");
  }

  return toPublicUser(found);
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const verified = verifySessionToken(token);
  if (!verified) return null;

  if (supabaseAdmin) {
    const cached = getUserCache().get(verified.id);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }

    const { data: exists, error } = await supabaseAdmin
      .from("users")
      .select(
        "id, email, name, workspace_name, password_hash, mcp_connected_at, created_at"
      )
      .eq("id", verified.id)
      .maybeSingle();

    if (error || !exists) return null;
    const publicUser = toPublicUser(exists as StoredUser);
    getUserCache().set(verified.id, {
      user: publicUser,
      expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
    return publicUser;
  }

  const users = loadLocalUsers();
  const exists = users.find((u) => u.id === verified.id);
  if (!exists) return null;
  return toPublicUser(exists);
}

/**
 * ActiveGuard for Server Components: redirects unauthenticated visitors to /login.
 */
export async function requireAuth(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export function getUserIdByMcpToken(token: string | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [userId] = parts;
  if (!userId) return null;

  const expected = Buffer.from(deriveMcpToken(userId));
  const provided = Buffer.from(token);
  if (
    expected.length === provided.length &&
    crypto.timingSafeEqual(expected, provided)
  ) {
    return userId;
  }
  return null;
}

export async function markMcpConnected(userId: string): Promise<void> {
  const now = new Date().toISOString();
  getUserCache().delete(userId);
  if (supabaseAdmin) {
    await supabaseAdmin
      .from("users")
      .update({ mcp_connected_at: now })
      .eq("id", userId)
      .is("mcp_connected_at", null);
    return;
  }

  const users = loadLocalUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx !== -1 && !users[idx].mcp_connected_at) {
    users[idx] = { ...users[idx], mcp_connected_at: now };
    saveLocalUsers(users);
  }
}
