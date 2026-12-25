import { useEffect, useRef, useState } from "react";

// The operation id and secret survive a reload so an interrupted deletion can be finished:
// the backend completes it only when a client asks again with the same pair.
const PENDING_KEY = "patternly.accountDeletion.pending";
const STATUS_ATTEMPTS = 10;
const STATUS_DELAY_MS = 3000;

const SIGN_IN_MESSAGES = {
  "auth/invalid-credential": "The email address or password is incorrect.",
  "auth/wrong-password": "The email address or password is incorrect.",
  "auth/user-not-found": "The email address or password is incorrect.",
  "auth/invalid-email": "The email address or password is incorrect.",
  "auth/too-many-requests": "Too many attempts. Try again later.",
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this page and try again.",
};
const SILENT_SIGN_IN_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request"]);
const DELETION_MESSAGES = {
  recent_reauthentication_required: "For your security, sign in again and confirm the deletion within 5 minutes.",
  account_not_found: "No Patternly account uses this sign-in.",
  account_deleted: "This account has already been deleted.",
  authentication_required: "Your sign-in is no longer valid. Sign in again.",
  web_unavailable: "Deleting an account on this page is not available right now. Use the email request below.",
};
const GENERIC_FAILURE = "The account was not deleted. Try again, or use the email request below.";
const STILL_RUNNING = "The deletion is still being completed. Reload this page in a few minutes to check, or write to us.";
const UNREACHABLE = "We could not reach Patternly, so we cannot tell whether the account was deleted. Check your connection and reload this page.";

function readPending() {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_KEY));
    return value && typeof value.operationId === "string" && typeof value.operationSecret === "string" ? value : null;
  } catch {
    return null;
  }
}
function writePending(operation) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(operation)); } catch { /* storage blocked: the deletion still runs, only resume after a reload is lost */ }
}
function clearPending() {
  try { localStorage.removeItem(PENDING_KEY); } catch { /* nothing stored */ }
}

function newOperation() {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  return { operationId: crypto.randomUUID(), operationSecret: Array.from(secret, (byte) => byte.toString(16).padStart(2, "0")).join("") };
}

function post(url, body, token) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

export function AccountDeletionPanel({ config }) {
  // phase: loading | signedOut | signedIn | pending | deleted
  const [phase, setPhase] = useState(() => (readPending() ? "pending" : "loading"));
  const [firebase, setFirebase] = useState(null);
  const [account, setAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [proofId, setProofId] = useState("");
  const disposed = useRef(false);
  const statusUrl = `${config.apiOrigin}/v1/web/account/deletion/status`;

  // Asks the backend to finish and report the operation:
  // "complete" (shown as deleted), "absent" (never recorded, nothing deleted), "pending" or "unreachable".
  const follow = async (operation) => {
    let answered = false;
    for (let attempt = 0; attempt < STATUS_ATTEMPTS && !disposed.current; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => { setTimeout(resolve, STATUS_DELAY_MS); });
      try {
        const response = await post(statusUrl, operation);
        answered = true;
        if (response.status === 404) {
          clearPending();
          return "absent";
        }
        const body = response.ok ? await response.json() : null;
        if (body?.status === "complete") {
          clearPending();
          setProofId(body.proofId || "");
          setPhase("deleted");
          return "complete";
        }
      } catch {
        // No answer three times in a row: stop waiting, the stored operation stays for the next visit.
        if (!answered && attempt >= 2) return "unreachable";
      }
    }
    return "pending";
  };

  useEffect(() => {
    disposed.current = false;
    void (async () => {
      const pending = readPending();
      const outcome = pending ? await follow(pending) : "absent";
      if (disposed.current || outcome === "complete") return;
      if (outcome === "pending") {
        setMessage(STILL_RUNNING);
        return;
      }
      try {
        const [{ getApps, getApp, initializeApp }, sdk] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
        const app = getApps().length ? getApp() : initializeApp(config.firebase);
        const auth = sdk.getAuth(app);
        if (config.authEmulatorOrigin && !auth.emulatorConfig) sdk.connectAuthEmulator(auth, config.authEmulatorOrigin, { disableWarnings: true });
        // Memory only: closing or reloading the page signs out.
        await sdk.setPersistence(auth, sdk.inMemoryPersistence);
        if (disposed.current) return;
        setFirebase({ auth, sdk });
        setMessage(outcome === "unreachable" ? UNREACHABLE : "");
      } catch {
        if (disposed.current) return;
        setMessage(DELETION_MESSAGES.web_unavailable);
      }
      setPhase("signedOut");
    })();
    return () => { disposed.current = true; };
    // config is a build-time constant, so this runs once per mount.
  }, []);

  const signOut = async () => {
    setAccount(null);
    setConfirmed(false);
    setPassword("");
    try { await firebase.sdk.signOut(firebase.auth); } catch { /* the in-memory session ends with the page anyway */ }
  };

  const signIn = async (start) => {
    setBusy(true);
    setMessage("");
    try {
      const result = await start(firebase.sdk, firebase.auth);
      if (firebase.sdk.getAdditionalUserInfo(result)?.isNewUser) {
        // This sign-in just created an empty Firebase user: there was no Patternly account to delete.
        await firebase.sdk.deleteUser(result.user).catch(() => {});
        await signOut();
        setMessage(DELETION_MESSAGES.account_not_found);
        return;
      }
      setAccount(result.user);
      setPassword("");
      setPhase("signedIn");
    } catch (error) {
      if (!SILENT_SIGN_IN_CODES.has(error?.code)) setMessage(SIGN_IN_MESSAGES[error?.code] || "Sign-in failed. Try again, or use the email request below.");
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = (event) => {
    event.preventDefault();
    void signIn((sdk, auth) => sdk.signInWithEmailAndPassword(auth, email.trim(), password));
  };
  const signInWithProvider = (providerId) => signIn((sdk, auth) => sdk.signInWithPopup(auth, providerId === "google.com" ? new sdk.GoogleAuthProvider() : new sdk.OAuthProvider(providerId)));

  const deleteAccount = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const operation = newOperation();
    let failure = GENERIC_FAILURE;
    try {
      const token = await account.getIdToken();
      writePending(operation);
      let response = null;
      try { response = await post(`${config.apiOrigin}/v1/web/account/deletion`, operation, token); } catch { /* outcome unknown: the status check below decides */ }
      const body = response ? await response.json().catch(() => null) : null;
      if (response?.ok) {
        clearPending();
        await signOut();
        setProofId(body?.proofId || "");
        setPhase("deleted");
        return;
      }
      const code = body?.error?.code;
      if (!response || code === "remote_deletion_pending") {
        setPhase("pending");
        const outcome = await follow(operation);
        if (outcome === "complete" || outcome === "pending") {
          await signOut();
          if (outcome === "pending") setMessage(STILL_RUNNING);
          return;
        }
        if (outcome === "unreachable") failure = UNREACHABLE;
      } else {
        clearPending();
        failure = DELETION_MESSAGES[code] || GENERIC_FAILURE;
      }
    } catch { /* token refresh failed: treated as a failed attempt */ } finally {
      setBusy(false);
    }
    await signOut();
    setPhase("signedOut");
    setMessage(failure);
  };

  if (phase === "deleted") {
    return (
      <section className="deletion-panel" aria-live="polite">
        <p><strong>Your Patternly account has been deleted.</strong></p>
        {proofId ? <p>Confirmation ID: <code>{proofId}</code>. Keep it if you want to refer to this deletion later.</p> : null}
        <p>A subscription bought through Google Play or the App Store is not cancelled by this. Cancel it in your store subscription settings.</p>
      </section>
    );
  }
  if (phase === "pending") {
    return (
      <section className="deletion-panel" aria-live="polite">
        <p className="deletion-message" role="status">{message || "Deleting your account. This can take a moment…"}</p>
      </section>
    );
  }
  const disabled = busy || phase === "loading";
  return (
    <section className="deletion-panel" aria-live="polite">
      {message ? <p className="deletion-message" role="status">{message}</p> : null}
      {phase === "signedIn" ? (
        <form onSubmit={deleteAccount}>
          <p>Signed in as <strong>{account.email || "your Patternly account"}</strong>.</p>
          <label className="deletion-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required />
            <span>I understand that my account and synchronized learning data will be permanently deleted and that this cannot be undone.</span>
          </label>
          <div className="deletion-actions">
            <button className="button button-danger" type="submit" disabled={busy || !confirmed}>{busy ? "Deleting…" : "Delete my account"}</button>
            <button className="button button-secondary" type="button" disabled={busy} onClick={() => { void signOut(); setPhase("signedOut"); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <form onSubmit={submitPassword}>
          <p>Sign in to the account you want to delete. Nothing is deleted until you confirm in the next step.</p>
          <label>Email address<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <div className="deletion-actions">
            <button className="button button-primary" type="submit" disabled={disabled || !firebase}>{busy ? "Signing in…" : "Sign in"}</button>
            <button className="button button-secondary" type="button" disabled={disabled || !firebase} onClick={() => { void signInWithProvider("google.com"); }}>Sign in with Google</button>
            {config.appleSignIn ? <button className="button button-secondary" type="button" disabled={disabled || !firebase} onClick={() => { void signInWithProvider("apple.com"); }}>Sign in with Apple</button> : null}
          </div>
        </form>
      )}
    </section>
  );
}
