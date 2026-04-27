import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LiveRoom from "@/components/LiveRoom";

export default async function LivePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: playbook } = await supabase
    .from("playbooks")
    .select("offer")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!playbook?.offer) redirect("/onboarding");

  return <LiveRoom />;
}
