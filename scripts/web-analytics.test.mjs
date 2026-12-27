import assert from "node:assert/strict";
import { test } from "node:test";
import { analyticsOrigin, countDemoAnswer, countPageView, visitChannel } from "../src/webAnalytics.js";

const own = "https://patternly.it";
const on = { VITE_PUBLIC_WEB_ANALYTICS: "true", VITE_PUBLIC_API_ORIGIN: "https://api.patternly.test" };

test("the referrer is reduced to a coarse category", () => {
  for (const [referrer, channel] of [
    ["", "Direct"],
    ["https://patternly.it/privacy", null],
    ["https://www.google.com/", "Organic Search"],
    ["https://www.google.co.uk/", "Organic Search"],
    ["https://pl.search.yahoo.com/", "Organic Search"],
    ["https://docs.google.com/document/d/1", "Referral"],
    ["https://mail.google.com/", "Email"],
    ["https://www.linkedin.com/feed", "Organic Social"],
    ["https://t.co/abc", "Organic Social"],
    ["https://notlinkedin.com/", "Referral"],
    ["https://example.com/private?q=1", "Referral"],
  ]) assert.equal(visitChannel(referrer, own), channel, referrer);
});

test("counting stays off until it is switched on with a safe API origin", () => {
  assert.equal(analyticsOrigin({ ...on, VITE_PUBLIC_WEB_ANALYTICS: undefined }, false), null);
  assert.equal(analyticsOrigin({ ...on, VITE_PUBLIC_API_ORIGIN: "http://api.patternly.test" }, false), null);
  assert.equal(analyticsOrigin(on, false), "https://api.patternly.test");
});

test("only the page path and the category are sent", (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (...args) => { calls.push(args); throw new Error("offline"); });
  globalThis.window = { location: { pathname: "/privacy.html", origin: own } };
  globalThis.document = { referrer: "https://example.com/private?q=1" };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  countPageView({});
  assert.equal(calls.length, 0);
  countPageView(on);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "https://api.patternly.test/v1/web/analytics/page-views");
  assert.deepEqual(JSON.parse(calls[0][1].body), { page: "/privacy", channel: "Referral" });
  assert.equal(calls[0][1].credentials, "omit");
  assert.equal(calls[0][1].referrerPolicy, "no-referrer");
  countDemoAnswer(on);
  countDemoAnswer(on);
  assert.equal(calls.length, 2, "a second try on the same page is not counted again");
  assert.equal(calls[1][0], "https://api.patternly.test/v1/web/analytics/demo-answers");
  assert.deepEqual(JSON.parse(calls[1][1].body), {});
});
