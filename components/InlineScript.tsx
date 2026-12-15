"use client";

/**
 * Inline <script> that runs during HTML parsing on hard loads. The type flips to
 * text/plain on the client so React doesn't warn about rendering a <script>
 * (see next/dist/docs/app/guides/preventing-flash-before-hydration.md).
 */
export default function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
