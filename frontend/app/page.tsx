import Link from "next/link";
import { RunConfigForm } from "@/components/RunConfigForm";

export default function HomePage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-5xl content-start gap-6 px-6 py-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-normal">Get Out</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Watch three partitioned AI agents coordinate through a generated escape room.
          </p>
        </div>
        <Link className="rounded-md border border-line px-3 py-2 text-sm font-medium" href="/runs">
          Past Runs
        </Link>
      </header>
      <RunConfigForm />
    </main>
  );
}

