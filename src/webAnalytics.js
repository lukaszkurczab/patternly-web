import { isOrigin } from "./apiOrigin.js";

// Counts page views and checked demo answers in Patternly's own daily totals. Nothing is stored in the browser and no
// identifier is sent: only the page path and a coarse source category of a page view leave the page.
// Off unless switched on separately, because the published privacy policy has to describe it first.
const SEARCH = /^(www\.|m\.|([a-z]{2}\.)?search\.)?(google|bing|duckduckgo|yahoo|ecosia|qwant|yandex|baidu|startpage)\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$/u;
const SOCIAL = /(^|\.)(linkedin\.com|lnkd\.in|facebook\.com|instagram\.com|reddit\.com|youtube\.com|x\.com|twitter\.com|t\.co|threads\.net|tiktok\.com)$/u;
const EMAIL = /^(mail\.|outlook\.|com\.google\.android\.gm$)/u;

export function visitChannel(referrer, ownOrigin) {
  if (!referrer) return "Direct";
  let url;
  try { url = new URL(referrer); } catch { return "Direct"; }
  if (url.origin === ownOrigin) return null;
  if (EMAIL.test(url.hostname)) return "Email";
  if (SEARCH.test(url.hostname)) return "Organic Search";
  if (SOCIAL.test(url.hostname)) return "Organic Social";
  return "Referral";
}

export function analyticsOrigin(environment, development) {
  if (environment.VITE_PUBLIC_WEB_ANALYTICS !== "true" || !isOrigin(environment.VITE_PUBLIC_API_ORIGIN, development)) return null;
  return environment.VITE_PUBLIC_API_ORIGIN;
}

function post(path, environment, body) {
  const apiOrigin = analyticsOrigin(environment, environment.DEV === true);
  if (!apiOrigin) return;
  fetch(`${apiOrigin}${path}`, {
    method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => { /* a lost count must never affect the page */ });
}

export function countPageView(environment = import.meta.env || {}) {
  const page = window.location.pathname.replace(/\.html$/u, "").replace(/(.)\/$/u, "$1");
  post("/v1/web/analytics/page-views", environment, { page, channel: visitChannel(document.referrer, window.location.origin) });
}

let demoAnswerCounted = false;
/** At most once per page load, whatever the answer. Nothing about the answer is sent. */
export function countDemoAnswer(environment = import.meta.env || {}) {
  if (demoAnswerCounted) return;
  demoAnswerCounted = true;
  post("/v1/web/analytics/demo-answers", environment, {});
}
