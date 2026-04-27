import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <main className="min-h-screen grid place-items-center bg-neutral-950 text-neutral-100 px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight">DiscoveryCoach</h1>
          <p className="text-neutral-400 mt-2 text-sm">
            Practice your discovery calls. Get coached live. Get scored after.
          </p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
