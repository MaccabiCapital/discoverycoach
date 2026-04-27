import Retell from "retell-sdk";

let cached: Retell | null = null;

export function retell() {
  if (!cached) {
    cached = new Retell({ apiKey: process.env.RETELL_API_KEY! });
  }
  return cached;
}
