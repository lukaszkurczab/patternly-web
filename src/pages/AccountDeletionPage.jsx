import { accountDeletionConfig } from "../accountDeletionConfig.js";
import { AccountDeletionPanel } from "../components/AccountDeletionPanel";
import { Brand } from "../components/Brand";
import { useClientReady } from "../hooks/useClientReady";
import { PUBLIC_LEGAL_TITLES, publicLegalPath } from "../publicLegalLocales.js";

// shortcut: the address and periods below repeat the APP legal config (privacy.privacyEmail,
// deletionTombstoneRetentionDays, deletionEvidenceRetentionMonths, the 7-day PITR disclosure);
// move them into the public legal export when that config next changes.
const PRIVACY_EMAIL = "privacy@patternly.it";

export function AccountDeletionPage() {
  // Client only and only with a complete public config: the prerendered page keeps the paths below.
  const deletionOnPage = useClientReady() && accountDeletionConfig !== null;
  return (
    <>
      <header className="legal-header"><Brand className="legal-brand" /></header>
      <main className="legal-document" id="main-content">
        <a className="legal-back" href="/">← Patternly</a>
        <p className="eyebrow">Account</p>
        <h1>Delete your Patternly account</h1>
        <article className="legal-copy" lang="en">
          <p>This page explains how to delete an account created in the Patternly app and what happens to your data. If you use Patternly without an account, your learning records are stored only on your device.</p>

          <h2>Delete your account in the app</h2>
          <ol>
            <li>Open Patternly and sign in to the account you want to delete.</li>
            <li>Go to Settings, then Account, then Delete account. If the app asks you to sync pending changes first, let the sync finish.</li>
            <li>Confirm your identity with your password or your sign-in provider.</li>
            <li>Press and hold the delete button for at least 3 seconds.</li>
          </ol>

          {deletionOnPage ? (
            <>
              <h2>Delete your account on this page</h2>
              <AccountDeletionPanel config={accountDeletionConfig} />
            </>
          ) : null}

          <h2>Request deletion without the app</h2>
          <p>If you cannot use the app, send an email to <a href={`mailto:${PRIVACY_EMAIL}?subject=Delete%20my%20Patternly%20account`}>{PRIVACY_EMAIL}</a> from the email address of your account and ask us to delete it. We may ask you to confirm your identity. We answer within one month.</p>

          <h2>What is deleted</h2>
          <ul>
            <li>Your sign-in account and the identifiers linked to it.</li>
            <li>Your synchronized learning data: selected track, session summaries, results, answers, review queue, goals and learning plans.</li>
            <li>The link between your account and content reports you sent earlier.</li>
          </ul>

          <h2>What is kept, and for how long</h2>
          <ul>
            <li>A keyed pseudonym that prevents the deleted account from being restored by accident: 7 days from deletion.</li>
            <li>A minimal proof that the deletion was completed (operation and confirmation identifiers, date and result, with no learning history): 12 calendar months.</li>
            <li>Earlier versions of the database kept for point-in-time recovery: up to 7 days.</li>
            <li>Preferences stored on your device stay there until you clear the app data or uninstall the app.</li>
          </ul>

          <h2>Subscriptions</h2>
          <p>Deleting your account does not cancel a subscription bought through Google Play or the App Store. Cancel it in your store subscription settings.</p>

          <p>The <a href={publicLegalPath("privacyPolicy", "en")}>privacy policy</a> describes retention in full.</p>
        </article>
      </main>
      <footer className="legal-footer"><a href={publicLegalPath("privacyPolicy", "en")}>{PUBLIC_LEGAL_TITLES.privacyPolicy.en}</a><a href={publicLegalPath("termsOfService", "en")}>{PUBLIC_LEGAL_TITLES.termsOfService.en}</a></footer>
    </>
  );
}
