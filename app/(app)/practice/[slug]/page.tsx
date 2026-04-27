import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PracticeRoom from "@/components/PracticeRoom";

export default async function PracticePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: persona } = await supabase
    .from("personas")
    .select("id, slug, name, tagline, description")
    .eq("slug", slug)
    .maybeSingle();
  if (!persona) notFound();

  const { data: playbook } = await supabase
    .from("playbooks")
    .select("offer")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!playbook?.offer) redirect("/onboarding");

  return <PracticeRoom persona={persona as { id: string; slug: string; name: string; tagline: string; description: string }} />;
}
