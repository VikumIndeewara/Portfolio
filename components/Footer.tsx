import { Suspense } from "react";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { site } from "@/content/site";
import { ArrowUpIcon } from "@/components/ui/Icons";
import ReplayBuildButton from "@/components/ReplayBuildButton";

/** Year is cached (Cache Components forbids a bare `new Date()` in prerender). */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

export default function Footer() {
  return (
    <footer data-section="Footer" className="border-t border-border bg-bg">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-4 px-6 py-8 font-mono text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          &copy;{" "}
          <Suspense fallback={null}>
            <CopyrightYear />
          </Suspense>{" "}
          {site.name}
          <span aria-hidden="true" className="mx-2 text-border">
            |
          </span>
          {site.footer.builtWith}
        </p>
        <div className="flex flex-wrap items-center gap-x-6">
          <ReplayBuildButton
            label={site.footer.replayBuild}
            className="inline-flex min-h-11 cursor-pointer items-center uppercase tracking-[0.18em] transition-colors hover:text-accent"
          />
          <Link
            href="/build-trace"
            className="inline-flex min-h-11 items-center uppercase tracking-[0.18em] transition-colors hover:text-accent"
          >
            {site.footer.buildTrace}
          </Link>
          <a
            href="#top"
            className="inline-flex min-h-11 items-center gap-1.5 uppercase tracking-[0.18em] transition-colors hover:text-accent"
          >
            {site.footer.backToTop}
            <ArrowUpIcon className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </footer>
  );
}
