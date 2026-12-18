import { cn } from "@/lib/cn";

export function TagPill({ name, onRemove, onClick, active = false, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition",
        active
          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-zinc-200 bg-zinc-100/80 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800/70 dark:text-zinc-300",
        onClick && "cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600",
        className
      )}
      onClick={onClick}
    >
      <span>{name}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          aria-label={`Remove tag ${name}`}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}
