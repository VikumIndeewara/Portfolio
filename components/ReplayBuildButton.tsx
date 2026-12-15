"use client";

/** Clears the "seen" flag and does a full load of "/" so the build tour plays again. */
export default function ReplayBuildButton({ label, className }: { label: string; className?: string }) {
  function replay() {
    try {
      localStorage.removeItem("buildTourSeen");
    } catch {
      // storage unavailable: the tour will simply not replay
    }
    if (location.pathname === "/") location.reload();
    // A full page load is intended: the tour's anti-flash script only runs on hard loads.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    else location.assign("/");
  }

  return (
    <button type="button" onClick={replay} className={className}>
      {label}
    </button>
  );
}
