import { useEffect, useState, type FormEvent } from "react";
import { Brain } from "lucide-react";
import {
  getAuthSetup,
  login,
  register,
  requestPasswordReset,
  resetPassword,
  setSessionToken,
  type AuthUser,
} from "../lib/api";

type AuthMode = "login" | "forgot" | "reset";

function getInitialAuthState() {
  const token = /^#reset=([a-f0-9]{64})$/i.exec(window.location.hash)?.[1] ?? null;
  if (token) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }
  return { mode: token ? "reset" as const : "login" as const, token };
}

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
  notice?: string;
}

export default function AuthPage({ onAuthenticated, notice }: AuthPageProps) {
  const [initialAuthState] = useState(getInitialAuthState);
  const [mode, setMode] = useState<AuthMode>(initialAuthState.mode);
  const [resetToken, setResetToken] = useState<string | null>(initialAuthState.token);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [requiresInitialSetup, setRequiresInitialSetup] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isRegistering = mode === "login" && requiresInitialSetup === true;

  useEffect(() => {
    getAuthSetup()
      .then(({ requiresInitialSetup: required }) => setRequiresInitialSetup(required))
      .catch((setupError: unknown) => {
        setRequiresInitialSetup(false);
        setError(setupError instanceof Error ? setupError.message : "Could not check account setup.");
      });
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError("");
    setStatusMessage("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || requiresInitialSetup === null) return;
    setSubmitting(true);
    setError("");
    setStatusMessage("");

    try {
      if (mode === "forgot") {
        await requestPasswordReset(email);
        setStatusMessage("If an account exists for that email, a password reset link may be sent shortly.");
      } else if (mode === "reset") {
        if (!resetToken) {
          setError("This password reset link is invalid or expired.");
        } else if (password !== confirmPassword) {
          setError("The passwords do not match.");
        } else {
          const response = await resetPassword(resetToken, password);
          setResetToken(null);
          setPassword("");
          setConfirmPassword("");
          setMode("login");
          setStatusMessage(response.message);
        }
      } else {
        const response = isRegistering
          ? await register(email, password, setupToken)
          : await login(email, password);
        setSessionToken(response.token);
        onAuthenticated(response.user);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "forgot"
    ? "Reset your password"
    : mode === "reset"
      ? "Choose a new password"
      : isRegistering
        ? "Create your personal account"
        : "Welcome back";
  const description = mode === "forgot"
    ? "Enter your account email and we will send a reset link if it is registered."
    : mode === "reset"
      ? "Choose a new password with at least 12 characters."
      : isRegistering
        ? "This one-time setup creates your private account."
        : "Sign in to your personal learning tracker.";

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon"><Brain size={22} /></div>
          <div>
            <h1>LearnOS</h1>
            <p>Your personal learning tracker</p>
          </div>
        </div>

        <h2>{title}</h2>
        <p className="auth-description">{description}</p>

        {(notice || error || statusMessage) && (
          <div className={error ? "auth-error" : "auth-notice"} role={error ? "alert" : "status"}>
            {error || statusMessage || notice}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode !== "reset" && (
            <>
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className="input-field"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </>
          )}

          {mode === "login" && (
            <>
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                className="input-field"
                type="password"
                autoComplete={isRegistering ? "new-password" : "current-password"}
                minLength={isRegistering ? 12 : undefined}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              {isRegistering && requiresInitialSetup && (
                <>
                  <label htmlFor="auth-setup-token">Initial setup token (first account only)</label>
                  <input
                    id="auth-setup-token"
                    className="input-field"
                    type="password"
                    autoComplete="off"
                    maxLength={256}
                    value={setupToken}
                    onChange={(event) => setSetupToken(event.target.value)}
                    required
                  />
                </>
              )}
              {isRegistering && <p className="auth-hint">Use at least 12 characters.</p>}
            </>
          )}

          {mode === "reset" && (
            <>
              <label htmlFor="auth-new-password">New password</label>
              <input
                id="auth-new-password"
                className="input-field"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <label htmlFor="auth-confirm-password">Confirm new password</label>
              <input
                id="auth-confirm-password"
                className="input-field"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </>
          )}

          <button
            className="btn-primary auth-submit"
            type="submit"
            disabled={submitting || (mode === "login" && requiresInitialSetup === null)}
          >
            {submitting
              ? "Please wait..."
              : mode === "forgot"
                ? "Send reset link"
                : mode === "reset"
                  ? "Update password"
                  : requiresInitialSetup === null
                    ? "Checking setup..."
                    : isRegistering
                      ? "Create account"
                      : "Sign in"}
          </button>
        </form>

        {mode === "login" && !isRegistering && (
          <button className="auth-link" type="button" onClick={() => switchMode("forgot")}>
            Forgot password?
          </button>
        )}
        {mode !== "login" && (
          <button className="auth-link" type="button" onClick={() => switchMode("login")}>
            Back to sign in
          </button>
        )}
      </section>
    </main>
  );
}
