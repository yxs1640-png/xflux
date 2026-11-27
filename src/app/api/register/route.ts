import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  clientIp,
  consumeRegisterIpLimit,
  isBlockedAbuseEmail,
} from "@/lib/abuse-guard";
import { prisma } from "@/lib/db";
import { generateApiKey, hashPassword } from "@/lib/crypto";
import { normalizeUserSourceFields, userSourceSchema } from "@/lib/user-source-schema";
import { AnalyticsEvents } from "@/lib/analytics/events";
import { identifyServerUser, trackServerEvent } from "@/lib/analytics/server";
import { issueEmailVerification } from "@/lib/email-verification";
import { UNVERIFIED_FREE_QUOTA } from "@/lib/quota";

const schema = z
  .object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().optional(),
  })
  .and(userSourceSchema);

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request);
    const ipLimit = consumeRegisterIpLimit(ip, 5, 60 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const data = schema.parse(body);
    const email = data.email.toLowerCase();

    if (isBlockedAbuseEmail(email)) {
      return NextResponse.json(
        { error: "Registration not allowed for this email" },
        { status: 403 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(data.password);
    const { key, hash, prefix } = generateApiKey();
    const source = normalizeUserSourceFields(data);

    const user = await prisma.user.create({
      data: {
        email: data.email.toLowerCase(),
        name: data.name,
        passwordHash,
        signupSource: source.userSource,
        signupSourceDetail: source.userSourceDetail,
        apiKeys: {
          create: {
            name: "Default",
            keyHash: hash,
            keyPrefix: prefix,
          },
        },
      },
    });

    await identifyServerUser(user.id, {
      email: user.email,
      name: user.name ?? undefined,
      plan_tier: user.planTier,
      ...(source.userSource ? { signup_source: source.userSource } : {}),
      ...(source.userSourceDetail ? { signup_source_detail: source.userSourceDetail } : {}),
    });
    await trackServerEvent(user.id, AnalyticsEvents.SIGNUP_COMPLETED, {
      ...(source.userSource ? { signup_source: source.userSource } : {}),
      ...(source.userSourceDetail ? { signup_source_detail: source.userSourceDetail } : {}),
    });

    // Soft-fail: account + key still work; unverified Free quota stays at UNVERIFIED_FREE_QUOTA.
    const verifyMail = await issueEmailVerification(user.id, user.email);
    if (!verifyMail.sent) {
      console.warn("Email verification send failed:", verifyMail.error);
    }

    return NextResponse.json({
      userId: user.id,
      email: user.email,
      apiKey: key,
      emailVerificationSent: verifyMail.sent,
      unverifiedQuota: UNVERIFIED_FREE_QUOTA,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.errors[0].message },
        { status: 400 }
      );
    }
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Registration failed" },
      { status: 500 }
    );
  }
}
