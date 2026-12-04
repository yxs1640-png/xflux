import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { CodeBlock, Callout, DocHeading } from "@/components/docs/doc-blocks";
import { DOC_BASE_URL } from "@/lib/docs-nav";

export const metadata = pageMetadata({
  title: "Quickstart",
  description:
    "Get started with the XFlux X/Twitter API in minutes. Create an account, copy your API key, and make your first request.",
  path: "/docs/quickstart",
});

export default function QuickstartPage() {
  return (
    <>
      <h1 className="text-4xl font-bold text-white mb-4">Quickstart</h1>
      <p className="text-zinc-400 mb-8">
        Two ways to get value fast: watch an account with a monitor, or call the REST API. Pick
        whichever matches your use case.
      </p>

      <DocHeading id="register">1. Create an account</DocHeading>
      <p className="text-zinc-400 text-sm leading-relaxed mb-4">
        <Link href="/register" className="text-sky-400 hover:underline">
          Register
        </Link>{" "}
        for a free account. No credit card required. A default API key is created automatically —
        you&apos;ll see the plaintext key once on the Dashboard welcome screen after signup.
      </p>

      <DocHeading id="monitor">2. Watch an account (recommended)</DocHeading>
      <p className="text-zinc-400 text-sm leading-relaxed mb-4">
        After signup, the welcome screen asks who to watch. Enter{" "}
        <code className="text-zinc-300">@username</code> (or pick a suggestion) and click{" "}
        <strong className="text-white">Start watching</strong>. We baseline existing tweets so you
        only get alerted on new posts. Free includes 1 monitor.
      </p>
      <Callout variant="info">
        Prefer coding first? Skip the monitor and use{" "}
        <strong className="text-white">Test API call</strong> on the same welcome screen — or open{" "}
        <Link href="/dashboard" className="text-sky-400 hover:underline">
          Dashboard
        </Link>{" "}
        later and run it from Getting started.
      </Callout>

      <DocHeading id="first-call">3. Make your first API call</DocHeading>
      <p className="text-zinc-400 text-sm leading-relaxed mb-4">
        On the welcome screen or Getting started checklist, click{" "}
        <strong className="text-white">Test API call</strong> to look up @elonmusk (uses 1 Free
        quota call). Or use curl with your key:
      </p>
      <CodeBlock>{`curl -X GET "${DOC_BASE_URL}/users/elonmusk" \\
  -H "Authorization: Bearer xflux_YOUR_KEY"`}</CodeBlock>

      <DocHeading id="api-key">4. Save your API key</DocHeading>
      <p className="text-zinc-400 text-sm leading-relaxed mb-4">
        Copy the key from the welcome screen right after signup — it won&apos;t be shown again. Keys
        are prefixed with <code className="text-zinc-300">xflux_</code>. Need a new one? Dashboard →
        API Keys → Create key.
      </p>
      <Callout variant="info">
        Registration creates a <strong>Default</strong> API key automatically. You do not need to
        create one manually before your first call.
      </Callout>

      <DocHeading id="next">Next steps</DocHeading>
      <ul className="list-disc list-inside space-y-2 text-zinc-400 text-sm">
        <li>
          <Link href="/docs/api" className="text-sky-400 hover:underline">
            API Reference
          </Link>{" "}
          — all endpoints and response shapes
        </li>
        <li>
          <Link href="/docs/monitors" className="text-sky-400 hover:underline">
            Monitors
          </Link>{" "}
          — intervals, keywords, and polling
        </li>
        <li>
          <Link href="/docs/webhooks" className="text-sky-400 hover:underline">
            Webhooks
          </Link>{" "}
          — push notifications to your server
        </li>
      </ul>
    </>
  );
}
