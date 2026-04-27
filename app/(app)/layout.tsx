import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-900 sticky top-0 z-40 bg-neutral-950/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/home" className="font-semibold tracking-tight">
            DiscoveryCoach
          </Link>
          <nav className="flex items-center gap-5 text-sm text-neutral-400">
            <Link href="/home" className="hover:text-neutral-100">Practice</Link>
            <Link href="/live" className="hover:text-neutral-100">Live call</Link>
            <Link href="/history" className="hover:text-neutral-100">History</Link>
            <Link href="/onboarding" className="hover:text-neutral-100">Playbook</Link>
            <Link href="/billing" className="hover:text-neutral-100">Billing</Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-6 py-8">{children}</main>
    </div>
  );
}
