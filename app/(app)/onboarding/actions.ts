"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function savePlaybook(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const offer = String(formData.get("offer") ?? "").trim();
  const icp = String(formData.get("icp") ?? "").trim();
  const objections = [
    formData.get("obj1"),
    formData.get("obj2"),
    formData.get("obj3"),
    formData.get("obj4"),
    formData.get("obj5"),
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  await supabase
    .from("playbooks")
    .upsert(
      { user_id: user.id, offer, icp, top_objections: objections },
      { onConflict: "user_id" },
    );

  redirect("/home");
}
