// Public (non-secret) Firebase web config and API origin for deleting an account on the
// account-deletion page. Any missing or invalid value turns the on-page deletion off and the
// page keeps its in-app and e-mail paths only.
const loopbackHosts = new Set(["localhost", "127.0.0.1"]);
const text = (value) => typeof value === "string" && value.trim().length > 0;

function isOrigin(value, allowLocalHttp) {
  if (!text(value)) return false;
  try {
    const url = new URL(value);
    if (value !== url.origin) return false;
    return url.protocol === "https:" || (allowLocalHttp && url.protocol === "http:" && loopbackHosts.has(url.hostname));
  } catch {
    return false;
  }
}

export function resolveAccountDeletionConfig(environment, development) {
  const firebase = {
    apiKey: environment.VITE_PUBLIC_FIREBASE_API_KEY,
    authDomain: environment.VITE_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: environment.VITE_PUBLIC_FIREBASE_PROJECT_ID,
    appId: environment.VITE_PUBLIC_FIREBASE_APP_ID,
  };
  const apiOrigin = environment.VITE_PUBLIC_API_ORIGIN;
  const authEmulatorOrigin = environment.VITE_PUBLIC_AUTH_EMULATOR_ORIGIN || "";
  if (!Object.values(firebase).every(text) || !isOrigin(apiOrigin, development)) return null;
  // An emulator address in a non-development build is a misconfiguration: stay off.
  if (authEmulatorOrigin && !(development && isOrigin(authEmulatorOrigin, true) && authEmulatorOrigin.startsWith("http:"))) return null;
  return {
    firebase, apiOrigin, authEmulatorOrigin,
    // Apple sign-in on the web needs its own Apple Services ID, so it is opt-in.
    appleSignIn: environment.VITE_PUBLIC_APPLE_SIGN_IN === "true",
  };
}

const environment = import.meta.env || {};
export const accountDeletionConfig = resolveAccountDeletionConfig(environment, environment.DEV === true);
