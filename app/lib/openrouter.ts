export function getOpenRouterKey(): string {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error("OPENROUTER_API_KEY is not set. Add it to .env.local.");
  }
  return key;
}

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
