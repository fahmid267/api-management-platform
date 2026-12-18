export const PLATFORM_PRESETS = [
  { name: "OpenAI", slug: "openai", short: "OA", accent: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" },
  { name: "Anthropic", slug: "anthropic", short: "AN", accent: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20" },
  { name: "AWS", slug: "aws", short: "AWS", accent: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20" },
  { name: "Stripe", slug: "stripe", short: "ST", accent: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20" },
  { name: "Firebase", slug: "firebase", short: "FB", accent: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 border-yellow-500/20" },
  { name: "Google Cloud", slug: "google-cloud", short: "GCP", accent: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20" },
  { name: "GitHub", slug: "github", short: "GH", accent: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/25" },
  { name: "Vercel", slug: "vercel", short: "VC", accent: "bg-zinc-500/10 text-zinc-800 dark:text-zinc-200 border-zinc-500/25" },
  { name: "Supabase", slug: "supabase", short: "SB", accent: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" },
  { name: "Resend", slug: "resend", short: "RS", accent: "bg-neutral-500/10 text-neutral-700 dark:text-neutral-300 border-neutral-500/25" },
  { name: "Cloudflare", slug: "cloudflare", short: "CF", accent: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20" },
  { name: "Twilio", slug: "twilio", short: "TW", accent: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20" },
  { name: "SendGrid", slug: "sendgrid", short: "SG", accent: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20" },
  { name: "Slack", slug: "slack", short: "SL", accent: "bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/20" },
  { name: "Datadog", slug: "datadog", short: "DD", accent: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20" },
];

export const CREDENTIAL_TYPES = [
  { value: "API_KEY", label: "API Key" },
  { value: "OAUTH_CLIENT", label: "OAuth Client" },
  { value: "ACCESS_TOKEN", label: "Access / Refresh Token" },
  { value: "MULTI_FIELD", label: "Multi-Field Credential" },
  { value: "OTHER", label: "Other Secret" },
];

export const SUGGESTED_TAGS = [
  "Production",
  "Development",
  "Personal",
  "Client Project",
  "Payment",
  "AI",
  "Cloud Infrastructure",
];

export const SECRET_FIELD_LABELS = {
  apiKey: "API Key",
  clientId: "Client ID",
  clientSecret: "Client Secret",
  accessToken: "Access Token",
  refreshToken: "Refresh Token",
  additionalSecret: "Additional Secret",
};

export function resolvePlatformSlug(platformName) {
  const normalized = String(platformName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const preset = PLATFORM_PRESETS.find(
    (p) => p.slug === normalized || p.name.toLowerCase() === String(platformName || "").trim().toLowerCase()
  );
  return preset ? preset.slug : normalized || "custom";
}

export function getPlatformMeta(platformName, platformSlug) {
  const slug = platformSlug || resolvePlatformSlug(platformName);
  const preset = PLATFORM_PRESETS.find((p) => p.slug === slug);
  if (preset) return preset;

  const words = String(platformName || "Key")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : String(platformName || "KV").slice(0, 2).toUpperCase();

  return {
    name: platformName || "Custom",
    slug,
    short: initials,
    accent: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20",
  };
}
