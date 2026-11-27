"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";

interface AuthFormProps {
  mode: "login" | "signup";
}

export function AuthForm({ mode: initialMode }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode: "login" | "signup") => {
    setMode(nextMode);
    setError(null);
  };

  const validateForm = (): string | null => {
    const trimmedEmail = email.trim();
    const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailRegex.test(trimmedEmail) || trimmedEmail.length > 254) {
      return "Please enter a valid email address";
    }

    if (isSignup) {
      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 80) {
        return "Full name must be between 2 and 80 characters";
      }
      if (password.length < 8 || password.length > 128) {
        return "Password must be between 8 and 128 characters";
      }
      if (!/(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
        return "Password must include at least one letter and one number";
      }
    } else {
      if (password.length < 6 || password.length > 128) {
        return "Password must be at least 6 characters";
      }
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/login";
      const payload = isSignup
        ? { name, email, password }
        : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleClick = () => {
    setError("Use email and password below to sign in.");
  };

  return (
    <div className="min-h-screen fintech-bg text-[#111827] antialiased flex flex-col justify-between">
      <main className="flex-1 flex flex-col justify-center items-center px-4 md:px-6 py-10 w-full max-w-[420px] mx-auto">
        {/* Centered Brand Logo */}
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-7 h-7 bg-[#111827] flex items-center justify-center rounded-lg shadow-sm">
            <span className="w-2 h-2 bg-secondary rounded-xs" />
          </div>
          <span className="text-[20px] font-semibold tracking-tight text-[#111827]">
            BillPulse
          </span>
        </div>

        {/* Elevated Minimalist Auth Card */}
        <div className="w-full bg-surface-white rounded-2xl border border-border-subtle/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-8 sm:p-10 flex flex-col">
          <div className="mb-6 text-center">
            <h1 className="text-[22px] leading-[28px] text-[#111827] tracking-[-0.02em] font-semibold mb-1.5">
              {isSignup ? "Create your account" : "Sign in to BillPulse"}
            </h1>
            <p className="text-[12px] leading-[16px] text-outline">
              {isSignup
                ? "Get started with BillPulse in seconds"
                : "Enter your details to access your account"}
            </p>
          </div>

          {/* Segmented Pill Control */}
          <div className="grid grid-cols-2 p-1 bg-border-subtle/50 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`py-1.5 text-center text-[12px] font-medium rounded-lg transition-all cursor-pointer ${
                !isSignup
                  ? "shadow-xs bg-surface-white text-[#111827]"
                  : "text-outline hover:text-[#111827]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`py-1.5 text-center text-[12px] font-medium rounded-lg transition-all cursor-pointer ${
                isSignup
                  ? "shadow-xs bg-surface-white text-[#111827]"
                  : "text-outline hover:text-[#111827]"
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Shared Google SSO Button */}
          <button
            type="button"
            onClick={handleGoogleClick}
            className="w-full h-11 px-4 rounded-xl bg-surface-white hover:bg-[#FAFAFA] border border-border-subtle text-[#111827] text-[14px] font-medium flex items-center justify-center gap-3 transition-all shadow-xs active:scale-[0.99] cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          {/* Divider */}
          <div className="relative flex items-center justify-center my-5">
            <div className="w-full h-px bg-border-subtle/80" />
            <span className="absolute bg-surface-white px-3 text-[12px] text-outline">
              or
            </span>
          </div>

          {error && (
            <div className="mb-4 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[12px] text-error font-medium">
              {error}
            </div>
          )}

          {/* Unified Interactive Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {isSignup && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="fullName"
                  className="text-[12px] text-[#374151] font-medium"
                >
                  Full Name
                </label>
                <input
                  id="fullName"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-11 px-3.5 rounded-xl bg-surface-white border border-border-subtle text-[#111827] placeholder:text-outline/70 text-[14px] focus:outline-none focus:border-[#111827] focus:ring-1 focus:ring-[#111827] transition-all"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="workEmail"
                className="text-[12px] text-[#374151] font-medium"
              >
                {isSignup ? "Work Email" : "Email"}
              </label>
              <input
                id="workEmail"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-white border border-border-subtle text-[#111827] placeholder:text-outline/70 text-[14px] focus:outline-none focus:border-[#111827] focus:ring-1 focus:ring-[#111827] transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="userPassword"
                  className="text-[12px] text-[#374151] font-medium"
                >
                  Password
                </label>
                {!isSignup && (
                  <button
                    type="button"
                    onClick={() =>
                      setError(
                        "Contact your workspace admin or reset via Supabase."
                      )
                    }
                    className="text-[12px] text-outline hover:text-[#111827] transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="userPassword"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={isSignup ? 8 : 6}
                  autoComplete={
                    isSignup ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-11 px-3.5 pr-10 rounded-xl bg-surface-white border border-border-subtle text-[#111827] placeholder:text-outline/70 text-[14px] focus:outline-none focus:border-[#111827] focus:ring-1 focus:ring-[#111827] transition-all"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-[#111827] p-0.5 rounded transition-colors flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? (
                    <Eye className="w-[18px] h-[18px]" />
                  ) : (
                    <EyeOff className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
              {isSignup && (
                <p className="text-[11px] text-outline mt-0.5">
                  Must be at least 8 characters
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-1 rounded-xl bg-[#111827] text-surface-white text-[14px] font-medium tracking-tight hover:bg-[#1f2937] active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-70 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {isSignup ? "Creating account..." : "Signing in..."}
                  </span>
                </>
              ) : (
                <span>{isSignup ? "Create account" : "Sign in"}</span>
              )}
            </button>

            <div className="text-center mt-2">
              <span className="text-[12px] text-outline">
                {isSignup
                  ? "Already have an account?"
                  : "Don't have an account?"}
              </span>
              <button
                type="button"
                onClick={() => switchMode(isSignup ? "login" : "signup")}
                className="ml-1 text-[12px] font-semibold text-[#111827] hover:underline focus:outline-none cursor-pointer"
              >
                {isSignup ? "Sign in" : "Sign up"}
              </button>
            </div>
          </form>
        </div>
      </main>

      <footer className="w-full py-6 flex justify-center items-center gap-4 text-outline text-[12px]">
        <div className="flex items-center gap-3">
          <a href="#" className="hover:text-[#111827] transition-colors">
            Terms
          </a>
          <span className="text-outline-variant">•</span>
          <a href="#" className="hover:text-[#111827] transition-colors">
            Privacy
          </a>
        </div>
        <span className="text-outline-variant">•</span>
        <span className="text-outline/80">© 2025 BillPulse Inc.</span>
      </footer>
    </div>
  );
}
