import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  signUpUser,
} from "@/lib/auth";
import { checkAuthRateLimit, recordAuthFailure } from "@/lib/rate-limit";

const SignupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name is too long"),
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
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long")
    .regex(
      /^(?=.*[A-Za-z])(?=.*\d).+$/,
      "Password must include at least one letter and one number"
    ),
  workspace_name: z.string().trim().max(80).optional(),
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

  try {
    const rateKey = `signup:${getClientIp(request)}`;
    const rate = checkAuthRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many signup attempts. Try again in ${rate.retryAfterSeconds}s.`,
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

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400, headers: noStoreHeaders }
      );
    }

    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      recordAuthFailure(rateKey);
      const firstError =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
        "Validation failed";
      return NextResponse.json(
        { error: firstError },
        { status: 400, headers: noStoreHeaders }
      );
    }

    const user = await signUpUser(parsed.data);
    const token = signSessionToken(user);

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.nextUrl.protocol === "https:";
    const response = NextResponse.json(
      { user },
      { status: 201, headers: noStoreHeaders }
    );
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: isHttps,
    });
    return response;
  } catch (error) {
    recordAuthFailure(`signup:${getClientIp(request)}`);
    const message =
      error instanceof Error ? error.message : "Failed to create account";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: noStoreHeaders }
    );
  }
}
