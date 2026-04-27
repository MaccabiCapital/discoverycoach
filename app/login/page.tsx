import { signInWithEmail } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const sp = await searchParams;

  return (
    <main className="min-h-screen grid place-items-center bg-neutral-950 text-neutral-100 px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight">DiscoveryCoach</h1>
          <p className="text-neutral-400 mt-2 text-sm">
            Practice your discovery calls. Get coached live. Get scored after.
          </p>
        </div>

        {sp.sent ? (
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-sm">
            <div className="font-medium">Check your email.</div>
            <div className="text-neutral-400 mt-1">
              We sent a magic link to <span className="text-neutral-200">{sp.sent}</span>.
            </div>
          </div>
        ) : (
          <form action={signInWithEmail} className="space-y-3">
            <label className="block">
              <span className="text-sm text-neutral-300">Email</span>
              <input
                type="email"
                name="email"
                required
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-lg bg-white text-neutral-950 py-2 text-sm font-medium hover:bg-neutral-200 transition"
            >
              Send magic link
            </button>
            {sp.error && (
              <p className="text-sm text-red-400">{decodeURIComponent(sp.error)}</p>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
