// Controlled component tests only; never aliased by the production Vite config.
const auth = { currentUser: null };
const control = { deletedUsers: [], signOuts: 0, isNewUser: false, persistence: "" };
globalThis.accountDeletionTestAuth = control;
const signedIn = (email) => {
  auth.currentUser = { uid: email, email, getIdToken: async () => `token:${email}` };
  return { user: auth.currentUser, isNewUser: control.isNewUser };
};
export const getAuth = () => auth;
export const connectAuthEmulator = () => {};
export const inMemoryPersistence = "memory";
export const setPersistence = async (_auth, persistence) => { control.persistence = persistence; };
export const signInWithEmailAndPassword = async (_auth, email, password) => {
  if (password === "wrong") throw Object.assign(new Error("controlled_wrong_password"), { code: "auth/invalid-credential" });
  return signedIn(email);
};
export class GoogleAuthProvider {}
export class OAuthProvider {}
export const signInWithPopup = async () => signedIn("popup-user@example.test");
export const getAdditionalUserInfo = (result) => ({ isNewUser: result.isNewUser });
export const deleteUser = async (user) => { control.deletedUsers.push(user.email); };
export const signOut = async () => { control.signOuts += 1; auth.currentUser = null; };
