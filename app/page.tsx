import { site } from "@/content/site";

// Temporary placeholder; sections are composed here in later steps.
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-6">
      <p className="font-mono text-sm text-muted">{site.name} — coming soon</p>
    </main>
  );
}
