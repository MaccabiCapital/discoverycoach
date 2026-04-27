/**
 * Substitute the user's playbook fields into a persona's system_prompt template.
 * The template uses {{user_offer}}, {{user_icp}}, {{user_objections}} placeholders.
 */
export function fillPersonaPrompt(
  template: string,
  playbook: { offer: string | null; icp: string | null; top_objections: string[] | null },
) {
  return template
    .replaceAll("{{user_offer}}", playbook.offer ?? "(rep hasn't filled in their offer yet)")
    .replaceAll("{{user_icp}}", playbook.icp ?? "(rep hasn't described their target buyer yet)")
    .replaceAll(
      "{{user_objections}}",
      (playbook.top_objections ?? []).filter(Boolean).join("; ") ||
        "(no specific objections provided)",
    );
}

/** "Janet — Skeptical CFO" → "Janet" */
export function firstName(personaName: string) {
  return personaName.split(/[—\-—]/)[0].trim();
}
