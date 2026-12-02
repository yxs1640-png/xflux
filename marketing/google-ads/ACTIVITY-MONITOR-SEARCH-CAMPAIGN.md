# Google Ads — Account Activity / Monitor / Alerts Search (plan only)

**Status:** Plan only — do **not** launch until Free-API Search AGs are live and spending with clean search terms.  
**Sibling plan:** [`FREE-API-SEARCH-CAMPAIGN.md`](./FREE-API-SEARCH-CAMPAIGN.md) owns free/x-api signup intent.  
**Organic proof (GSC ~28d to 2026-11-28):** mid-SERP pages with impressions + near-zero CTR — `/twitter-account-activity-api` (~268 impr @14.4), `/twitter-timeline-api` (~222 @15.8), plus monitor / crypto / webhook clusters.

---

## Goal & positioning vs Free-API campaign

| | Free-API Search | **This campaign (Activity / Monitor)** |
|--|-----------------|----------------------------------------|
| Intent | “Is there a free X/Twitter API / key?” | “Account Activity API / monitor @account / alerts / webhooks” |
| Primary conversion | Sign-up for Free key | Sign-up → **monitor created** (or Starter if webhook-intent) |
| Landing | `/free-x-api`, `/free-twitter-api` | AAA / monitor / webhook / crypto alert URLs below |
| Message | 1,000 calls, no card | Watch @handles, push to Discord/Slack/HTTPS — no enterprise AAA |

**Anti-cannibalization rule:**  
- Do **not** bid `free x api`, `free twitter api`, `x api free`, `free twitter api key`, etc. here.  
- Negate that cluster at campaign level (list below).  
- If a search term is mostly “free API key” with no monitor/AAA wording → Free campaign owns it.

**When to launch:** After Free AGs have ≥50 clicks and CTR ≥3%, **or** when remaining Ads credit must be spent on a second high-intent theme before expiry. Prefer Phrase match only in week 1.

---

## Campaign settings (starter)

| Setting | Value |
|---------|--------|
| Name | `Search \| Activity Monitor Alerts \| US` |
| Type | **Search** only (Display / Partners **off**) |
| Goal | Same primary conversion as Free Search (sign-up); optionally secondary: monitor created if tracked |
| Geo | US first (match Free Search); CA/UK/AU week 3+ if CPA ok |
| Language | English |
| Bidding | Maximize conversions |
| Budget | **¥8–15/day** to start — below Free Search; raise only if CTR ≥3% and signup rate ≥5% after ~40 clicks |
| Relative split | Free Search gets the larger share of credit; this campaign is the **second** paid theme, not a replacement |
| Networks | Search only |

Pause / do not revive the old **Long-tail Webhook Search** (0 impr) — fold intent into AG3–AG4 here instead of a zombie campaign.

---

## Ad group structure

### AG1 — Account Activity API (highest organic proof)

**Final URL**

```
https://www.xfluxapi.com/twitter-account-activity-api?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=aaa
```

**Alt / sitelink depth:** `/twitter-account-activity-api-example`, `/account-activity-api-alternative`

**Keywords — Phrase**

```
"twitter account activity api"
"account activity api twitter"
"twitter aaa api"
"x account activity api"
"account activity api"
"twitter account activity api alternative"
"account activity api alternative"
```

**Exact (after Phrase proves CTR)**

```
[twitter account activity api]
[account activity api alternative]
```

---

### AG2 — Monitor Twitter / tweet monitoring

**Final URL**

```
https://www.xfluxapi.com/monitor-twitter-account?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=monitor
```

**Keywords — Phrase**

```
"monitor twitter account"
"monitor twitter"
"watch twitter account"
"twitter account monitor"
"track twitter account"
"tweet monitoring"
"twitter monitoring"
"monitor tweets"
```

---

### AG3 — Webhooks (Discord / Slack / HTTPS)

**Final URL (pick by AG split or rotate sitelinks)**

```
https://www.xfluxapi.com/monitor-twitter-account-webhook?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=webhook
```

Discord-heavy terms → `/twitter-discord-alerts`  
Slack-heavy terms → `/twitter-slack-alerts` or `/connect-slack-to-twitter`  
Hub sitelink → `/twitter-webhook`

**Keywords — Phrase**

```
"twitter webhook"
"monitor twitter account webhook"
"twitter to discord webhook"
"twitter discord alerts"
"twitter to slack webhook"
"twitter slack alerts"
"connect slack to twitter"
"x account monitor webhook"
```

Start Discord + generic webhook first (stronger organic signal ~pos15). Add Slack AG later if CPC acceptable.

---

### AG4 — Crypto alerts / signals (week 2+)

Only if AG1–AG2 CTR ≥3%. Crypto CPC can spike; keep Phrase tight.

**Final URL**

```
https://www.xfluxapi.com/use-cases/crypto-alerts?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=crypto
```

Alt: `/twitter-crypto-signals`

**Keywords — Phrase**

```
"crypto twitter alerts"
"twitter crypto signals"
"memecoin twitter alerts"
"crypto kol twitter"
"solana twitter monitor"
"twitter crypto trading signals"
```

**Negatives inside AG4:** `telegram signals`, `pump group`, `guaranteed`, `vip signals`, `free signals group`

---

### AG5 — Timeline API (optional, low budget)

Organic: impressions, **0 clicks** — paid may validate CTR copy, but intent is more “read API” than monitor. Cap spend; or leave organic-only for 2 weeks after SEO title fix.

**Final URL**

```
https://www.xfluxapi.com/twitter-timeline-api?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=timeline
```

**Keywords — Phrase**

```
"twitter timeline api"
"twitter user timeline api"
"get user tweets api"
"x timeline api"
```

---

### AG6 — Node SDK / webhook Node (optional, week 3)

**Final URL**

```
https://www.xfluxapi.com/twitter-webhook-nodejs?utm_source=google&utm_medium=cpc&utm_campaign=search_activity_monitor_v1&utm_content=node
```

Sitelink: `/docs/guides/nodejs`

**Keywords — Phrase**

```
"twitter webhook nodejs"
"twitter api nodejs"
"node twitter webhook"
"verify twitter webhook node"
```

---

## Landing page map (existing URLs only)

| Intent | Landing |
|--------|---------|
| Account Activity / AAA | `/twitter-account-activity-api` |
| AAA how-to | `/twitter-account-activity-api-example` |
| Monitor @account | `/monitor-twitter-account` |
| Monitor → webhook | `/monitor-twitter-account-webhook` |
| Webhook hub | `/twitter-webhook` |
| Discord | `/twitter-discord-alerts` |
| Slack | `/twitter-slack-alerts`, `/connect-slack-to-twitter` |
| Crypto alerts | `/use-cases/crypto-alerts`, `/twitter-crypto-signals` |
| Timeline pull | `/twitter-timeline-api` |
| Node webhook | `/twitter-webhook-nodejs` |
| Free tier (sitelink only) | `/free-x-api` — **do not** make Free the primary Final URL in this campaign |

---

## Campaign negatives (critical)

Apply at **campaign** level so Free Search keeps that traffic:

```
free x api
free twitter api
x api free
twitter api free
free x api key
free twitter api key
x api key free
twitter api key free
is x api free
is twitter api free
x api free tier
twitter free api
api free twitter
```

Shared junk (same spirit as Free campaign):

```
official
developer.x.com
developer portal
twitter blue
twitter premium
post tweet
posting api
write api
dm api
jobs
salary
course
udemy
certificate
scrape
scraping
nitter
selenium
puppeteer
hack
crack
nulled
firehose
filtered stream
```

Crypto AG extras: `guaranteed`, `vip`, `telegram group`, `signal group`

---

## Bid / budget (relative, not fake precision)

1. **Week 0–1:** Free Search still #1 spend; this campaign **¥8–12/day**, AG1 + AG2 only.  
2. **If credit expiry near:** temporarily **¥20–30/day** on AG1+AG2+AG3 only — never Broad.  
3. **Steady state:** Free Search ~1.5–2× this campaign’s daily budget.  
4. **Kill AG** if after ~40 clicks: CTR <2% or 0 signups and bounce-looking landing.  
5. Do **not** open AG4–AG6 until AG1 or AG2 clears the CTR bar.

---

## RSA themes (3–5) — paste angles, not full 15×4 dumps

### Theme A — AAA alternative (AG1)

- Headlines: `Twitter Account Activity API Alt` · `Skip Enterprise AAA` · `Watch Public @Accounts` · `Self-Serve Monitors` · `Webhooks From $19/mo` · `No Partner Application` · `Free 1 Monitor to Start` · `Discord / Slack / HTTPS` · `XFlux Monitors`  
- Descriptions: Self-serve alternative to enterprise Account Activity API for public @handles. Free monitor + Dashboard; live signed webhooks on Starter.

### Theme B — Monitor without DIY (AG2)

- Headlines: `Monitor Twitter Account Free` · `Stop DIY Tweet Polling` · `1 Free @handle Monitor` · `Keyword Filters Built In` · `Alerts to Discord or Slack` · `Dashboard Hit History` · `No Cron Job Required`  
- Descriptions: Monitor a public Twitter/X account without building a poller. Free: 1 monitor. Live push when you upgrade.

### Theme C — Webhook delivery (AG3)

- Headlines: `Twitter → Discord Webhooks` · `Twitter → Slack Alerts` · `Signed monitor.hit POSTs` · `Paste Incoming Webhook URL` · `HMAC Verify Supported` · `Test Webhook on Free`  
- Descriptions: Account monitor hits → Discord, Slack, or your HTTPS endpoint. Test on Free; live delivery on Starter.

### Theme D — Crypto KOLs (AG4)

- Headlines: `Crypto Twitter Alerts` · `Monitor KOLs & Projects` · `Cashtag Keyword Filters` · `Not a Signal Telegram Group` · `Discord Alerts for KOLs`  
- Descriptions: Build your own crypto Twitter alerts from public accounts you choose — monitors + webhooks, not a paid signal group.

### Theme E — Timeline pull (AG5, optional)

- Headlines: `Twitter Timeline API` · `GET User Tweets by @handle` · `Free 1,000 Calls/Mo` · `MCP: xflux_get_user_tweets`  
- Descriptions: On-demand user timeline for public accounts. For always-on alerts, use monitors instead of cron.

**Guardrails:** Never claim official X partner, real-time firehose, guaranteed trading signals, or unlimited free webhooks.

---

## Sitelinks / callouts

| Sitelink | URL |
|----------|-----|
| Account Activity alt | `/twitter-account-activity-api?...` |
| Monitor Twitter | `/monitor-twitter-account?...` |
| Webhook setup | `/monitor-twitter-account-webhook?...` |
| Crypto alerts | `/use-cases/crypto-alerts?...` |
| Free tier (cross-sell) | `/free-x-api?...` |

Callouts: `No enterprise AAA needed` · `1 free monitor` · `Discord & Slack ready` · `HMAC-signed webhooks` · `Public accounts only`

---

## Success metrics / kill or scale

| Metric | Kill / fix | Scale |
|--------|------------|--------|
| CTR | < 2% after 40+ impr → rewrite RSA or pause AG | ≥ 3–4% keep |
| CPC (CNY) | Sustained > Free Search CPC by a lot with no signups → Exact + negatives | Stable + signups → +¥5/day |
| Click → register | < 5% → check LP speed / CTA / intent match | ≥ 8–10% good |
| Register → monitor | Track if possible; if signups but 0 monitors → LP too API-generic | Monitors created → lean budget here vs Free |
| Search terms | Free-API leakage → add negatives immediately | Promote Exact winners |

**Pause whole campaign** if after ~¥300–500 spend: CTR <2% across AGs **and** 0 signups.  
**Scale** AG1 first (strongest GSC proof), then AG2; AG3 only with Discord/Slack terms that convert.

---

## Founder checklist (launch day)

1. Confirm Free Search AGs exist and negatives don’t overlap wrongly.  
2. Create `Search | Activity Monitor Alerts | US` with AG1 + AG2 only.  
3. Paste Theme A / B RSAs; Final URLs + UTM as above (`utm_campaign=search_activity_monitor_v1`).  
4. Apply Free-API **and** junk negatives.  
5. Budget ¥8–15/day; review Search terms at day 3 and day 7.  
6. Add AG3 Discord/webhook only after AG1 or AG2 clears CTR bar.

---

## Tracking

| Field | Value |
|-------|--------|
| `utm_campaign` | `search_activity_monitor_v1` |
| `utm_content` | `aaa` / `monitor` / `webhook` / `crypto` / `timeline` / `node` |
| Do not change | PMax conversion goals / Free campaign naming |

---

## After SEO deploys

Organic title/meta refreshes shipped for AAA, timeline, monitor, crypto pages — give GSC **7–14 days** before judging organic CTR. Paid copy should echo the same “alternative / no enterprise / free 1 monitor” angles so QS and LP experience stay aligned.
