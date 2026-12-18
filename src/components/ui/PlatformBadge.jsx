import { getPlatformMeta } from "@/lib/platforms";
import { cn } from "@/lib/cn";

export function PlatformBadge({ platformName, platformSlug, size = "md" }) {
  const meta = getPlatformMeta(platformName, platformSlug);
  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-[11px] rounded-md"
      : size === "lg"
      ? "h-10 w-10 text-xs rounded-lg"
      : "h-8 w-8 text-xs rounded-lg";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center border font-mono font-semibold tracking-tight",
        sizeClass,
        meta.accent
      )}
      aria-hidden="true"
    >
      {meta.short}
    </span>
  );
}
