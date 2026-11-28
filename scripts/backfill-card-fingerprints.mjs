/**
 * Backfill Stripe card.fingerprint → CardFingerprint for active/trialing users.
 * Oldest account wins on conflict; later accounts are canceled + tagged BANNED_CARD_REUSE_*.
 *
 * Usage (live key required for production subs):
 *   STRIPE_SECRET_KEY=sk_live_... DATABASE_URL=... node scripts/backfill-card-fingerprints.mjs
 * Optional: --dry-run
 */
import { readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";
import Stripe from "stripe";

function loadEnv(path) {
  try {
    const text = readFileSync(path, "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m) continue;
      let v = m[2];
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (!process.env[m[1]]) process.env[m[1]] = v;
    }
  } catch {
    /* missing file ok */
  }
}

loadEnv(".env.local");
loadEnv(".env");

const dryRun = process.argv.includes("--dry-run");
const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key?.startsWith("sk_")) {
  console.error("STRIPE_SECRET_KEY required");
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});
const stripe = new Stripe(key);

const users = await prisma.user.findMany({
  where: {
    subscriptionStatus: { in: ["active", "trialing"] },
    stripeSubscriptionId: { not: null },
  },
  select: {
    id: true,
    email: true,
    subscriptionStatus: true,
    stripeCustomerId: true,
    stripeSubscriptionId: true,
    signupSourceDetail: true,
    createdAt: true,
  },
  orderBy: { createdAt: "asc" },
});

console.log(
  `${dryRun ? "[dry-run] " : ""}Backfill ${users.length} users (key=${key.slice(0, 7)}…)`
);

const day = new Date().toISOString().slice(0, 10);

for (const u of users) {
  try {
    const sub = await stripe.subscriptions.retrieve(u.stripeSubscriptionId, {
      expand: ["default_payment_method"],
    });
    let pm = sub.default_payment_method;
    if (typeof pm === "string") pm = await stripe.paymentMethods.retrieve(pm);
    if (!pm || typeof pm === "string") {
      const customerId =
        u.stripeCustomerId ||
        (typeof sub.customer === "string" ? sub.customer : sub.customer?.id);
      const listed = await stripe.paymentMethods.list({
        customer: customerId,
        type: "card",
        limit: 1,
      });
      pm = listed.data[0] ?? null;
    }
    const fp = pm?.card?.fingerprint;
    if (!fp) {
      console.log(`  SKIP no-fp ${u.email}`);
      continue;
    }

    const existing = await prisma.cardFingerprint.findUnique({
      where: { fingerprint: fp },
    });

    if (!existing) {
      if (!dryRun) {
        await prisma.cardFingerprint.create({
          data: {
            fingerprint: fp,
            userId: u.id,
            stripeCustomerId: u.stripeCustomerId,
            stripePaymentMethodId: pm.id,
            brand: pm.card.brand,
            last4: pm.card.last4,
          },
        });
      }
      console.log(`  CLAIM ${u.email} ${pm.card.brand} ****${pm.card.last4}`);
      continue;
    }

    if (existing.userId === u.id) {
      console.log(`  OK ${u.email} ****${pm.card.last4}`);
      continue;
    }

    console.log(
      `  CONFLICT ${u.email} vs owner=${existing.userId} — cancel+ban`
    );
    if (dryRun) continue;

    try {
      await stripe.subscriptions.cancel(u.stripeSubscriptionId);
    } catch (err) {
      console.log(`    cancel err: ${err.message}`);
    }

    await prisma.user.update({
      where: { id: u.id },
      data: {
        planTier: "FREE",
        stripeSubscriptionId: null,
        stripePriceId: null,
        subscriptionStatus: "canceled",
        subscriptionPeriodEnd: null,
        starterTrialUsedAt: new Date(),
        ...(u.signupSourceDetail?.startsWith("BANNED_")
          ? {}
          : { signupSourceDetail: `BANNED_CARD_REUSE_${day}` }),
      },
    });
  } catch (e) {
    console.log(`  ERR ${u.email}: ${e.message}`);
  }
}

const count = await prisma.cardFingerprint.count();
console.log(`CardFingerprint rows: ${count}`);
await prisma.$disconnect();
