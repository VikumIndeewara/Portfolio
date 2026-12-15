"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { site, type SectionId } from "@/content/site";
import { usePrefersReducedMotion } from "@/components/ui/usePrefersReducedMotion";

const SCROLL_THRESHOLD = 8;
/** Matches Tailwind's `md` breakpoint, where the desktop links take over. */
const DESKTOP_QUERY = "(min-width: 768px)";

function subscribeScroll(onChange: () => void): () => void {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** True once the page has scrolled past a few pixels (false on the server). */
function useScrolled(): boolean {
  return useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > SCROLL_THRESHOLD,
    () => false,
  );
}

const NAV_IDS = new Set<string>(site.nav.map((l) => l.id));

/**
 * Tracks which nav section currently sits in the middle band of the viewport.
 * Re-observes when the route changes, since the Nav persists across navigations.
 */
function useActiveSection(pathname: string): SectionId | null {
  const [active, setActive] = useState<SectionId | null>(null);

  useEffect(() => {
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>("section[id]"),
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id;
          // Non-nav sections (e.g. the hero, #top) clear the highlight.
          setActive(NAV_IDS.has(id) ? (id as SectionId) : null);
        }
      },
      // A thin band across the middle of the viewport decides the active section.
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 },
    );

    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [pathname]);

  return active;
}

type NavAnchorProps = Omit<ComponentProps<"a">, "href"> & { href: string; isHome: boolean };

/**
 * On the home page a plain anchor keeps native smooth in-page scrolling;
 * elsewhere a Link navigates client-side to "/#id".
 */
function NavAnchor({ href, isHome, ...props }: NavAnchorProps) {
  if (isHome) return <a href={href} {...props} />;
  return <Link href={`/${href}`} {...props} />;
}

export default function Nav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const scrolled = useScrolled();
  const observedActive = useActiveSection(pathname);
  // Section highlighting only applies on the home page.
  const active = isHome ? observedActive : null;
  const reduce = usePrefersReducedMotion();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  // Close the mobile menu on Escape and return focus to the toggle.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        // Consume the key so other Escape handlers (e.g. the build tour) ignore it.
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    // Capture phase: runs before document-level bubble listeners.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  // Close the mobile menu once the viewport reaches the desktop breakpoint.
  useEffect(() => {
    if (!open) return;
    // The toggle is hidden at this breakpoint, so the menu only opens below it.
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setOpen(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [open]);

  // Close the mobile menu on a pointer press outside the header.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !headerRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const solid = scrolled || open;
  const underlineTransition = reduce
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  return (
    <header
      ref={headerRef}
      data-section="Nav"
      className={`sticky top-0 z-50 w-full border-b transition-colors duration-300 ${
        solid
          ? "border-border bg-bg/80 backdrop-blur-md"
          : "border-transparent bg-transparent"
      }`}
    >
      <nav aria-label={site.a11y.primaryNav}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <NavAnchor
            href="#top"
            isHome={isHome}
            onClick={() => setOpen(false)}
            className="group flex min-h-11 items-center gap-2 font-semibold tracking-tight text-text"
          >
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-accent shadow-[0_0_12px_var(--accent)] transition-transform group-hover:scale-125"
            />
            {site.name}
          </NavAnchor>

          {/* Desktop links */}
          <ul className="hidden items-center gap-1 md:flex">
            {site.nav.map((link) => {
              const isActive = active === link.id;
              return (
                <li key={link.id}>
                  <NavAnchor
                    href={`#${link.id}`}
                    isHome={isHome}
                    aria-current={isActive ? "location" : undefined}
                    className={`relative flex h-11 items-center px-3 font-mono text-sm transition-colors ${
                      isActive ? "text-text" : "text-muted hover:text-text"
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-underline"
                        aria-hidden="true"
                        transition={underlineTransition}
                        className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]"
                      />
                    )}
                  </NavAnchor>
                </li>
              );
            })}
          </ul>

          {/* Mobile toggle */}
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? site.a11y.closeMenu : site.a11y.openMenu}
            onClick={() => setOpen((o) => !o)}
            className="relative -mr-2 flex h-11 w-11 items-center justify-center rounded-md text-text hover:bg-surface md:hidden"
          >
            <span aria-hidden="true" className="relative block h-3.5 w-5">
              <span
                className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all duration-200 ${
                  open ? "top-1.5 rotate-45" : "top-0"
                }`}
              />
              <span
                className={`absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current transition-opacity duration-200 ${
                  open ? "opacity-0" : "opacity-100"
                }`}
              />
              <span
                className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all duration-200 ${
                  open ? "top-1.5 -rotate-45" : "top-3"
                }`}
              />
            </span>
          </button>
        </div>

        {/* Mobile panel (always present so aria-controls resolves) */}
        <div id={menuId} className="md:hidden">
          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                key="mobile-menu"
                initial={reduce ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="border-t border-border bg-bg/95 backdrop-blur-md"
              >
                <ul className="mx-auto flex max-w-6xl flex-col px-6 py-3">
                  {site.nav.map((link) => {
                    const isActive = active === link.id;
                    return (
                      <li key={link.id}>
                        <NavAnchor
                          href={`#${link.id}`}
                          isHome={isHome}
                          onClick={() => setOpen(false)}
                          aria-current={isActive ? "location" : undefined}
                          className={`flex items-center gap-3 border-l-2 py-3 pl-4 font-mono text-sm transition-colors ${
                            isActive
                              ? "border-accent text-text"
                              : "border-transparent text-muted hover:text-text"
                          }`}
                        >
                          {link.label}
                        </NavAnchor>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </nav>
    </header>
  );
}
