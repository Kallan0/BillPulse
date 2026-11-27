import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  loginUser,
  signSessionToken,
} from "@/lib/auth";
import {
  checkAuthRateLimit,
  clearAuthFailures,
  recordAuthFailure,
} from "@/lib/rate-limit";

const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(5, "Valid email is required")
    .max(254, "Email is too long")
    .regex(
      /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/,
      "Valid email is required"
    ),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password is too long"),
});

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const noStoreHeaders = { "Cache-Control": "no-store" };
  const ip = getClientIp(request);
  let rateKey = `login:${ip}:unknown`;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400, headers: noStoreHeaders }
      );
    }

    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
        "Validation failed";
      return NextResponse.json(
        { error: firstError },
        { status: 400, headers: noStoreHeaders }
      );
    }

    rateKey = `login:${ip}:${parsed.data.email.toLowerCase()}`;
    const rate = checkAuthRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: {
            ...noStoreHeaders,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const user = await loginUser(parsed.data);
    clearAuthFailures(rateKey);

    const token = signSessionToken(user);
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.nextUrl.protocol === "https:";

    const response = NextResponse.json({ user }, { headers: noStoreHeaders });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: isHttps,
    });
    return response;
  } catch (error) {
    recordAuthFailure(rateKey);

    const message =
      error instanceof Error ? error.message : "Invalid email or password";
    return NextResponse.json(
      { error: message },
      { status: 401, headers: noStoreHeaders }
    );
  }
}
