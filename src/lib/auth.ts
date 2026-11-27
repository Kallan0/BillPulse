import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

export const SESSION_COOKIE_NAME = "billpulse_session";
const USERS_FILE = path.join(process.cwd(), ".billpulse-users.json");

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  workspace_name: string;
  mcp_token: string;
  created_at: string;
}

interface StoredUser extends AuthUser {
  password_hash: string;
}

const globalForUsers = globalThis as unknown as {
  __billpulseUsers?: StoredUser[];
};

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

function getSupabaseAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false },
  });
}

function deriveMcpToken(userId: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`mcp:${userId}`)
    .digest("hex");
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

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspace_name: user.workspace_name,
    mcp_token: user.mcp_token,
    created_at: user.created_at,
  };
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

  const supabase = getSupabaseAuthClient();
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        data: { name, workspace_name },
      },
    });
    if (error || !data.user) {
      throw new Error(error?.message || "Failed to create account");
    }
    return {
      id: data.user.id,
      email: data.user.email || email,
      name,
      workspace_name,
      mcp_token: deriveMcpToken(data.user.id),
      created_at: data.user.created_at || new Date().toISOString(),
    };
  }

  const users = loadLocalUsers();
  if (users.some((u) => u.email === email)) {
    throw new Error("An account with this email already exists");
  }

  const id = crypto.randomUUID();
  const newUser: StoredUser = {
    id,
    email,
    name,
    workspace_name,
    mcp_token: deriveMcpToken(id),
    created_at: new Date().toISOString(),
    password_hash: hashPassword(input.password),
  };

  saveLocalUsers([...users, newUser]);
  return toPublicUser(newUser);
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();

  const supabase = getSupabaseAuthClient();
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error || !data.user) {
      throw new Error("Invalid email or password");
    }
    const meta = (data.user.user_metadata ?? {}) as Record<string, string>;
    return {
      id: data.user.id,
      email: data.user.email || email,
      name: meta.name || email.split("@")[0],
      workspace_name: meta.workspace_name || "Workspace",
      mcp_token: deriveMcpToken(data.user.id),
      created_at: data.user.created_at || new Date().toISOString(),
    };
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

  // When using local credential store, ensure the user still exists on disk
  if (!getSupabaseAuthClient()) {
    const users = loadLocalUsers();
    const exists = users.find((u) => u.id === verified.id);
    if (!exists) return null;
    return toPublicUser(exists);
  }

  return verified;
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
  const users = loadLocalUsers();
  for (const user of users) {
    const expected = Buffer.from(user.mcp_token);
    const provided = Buffer.from(token);
    if (
      expected.length === provided.length &&
      crypto.timingSafeEqual(expected, provided)
    ) {
      return user.id;
    }
  }
  return null;
}
