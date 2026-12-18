import { Clock, KeyRound, Layers, Star } from "lucide-react";

export function DashboardStats({ stats }) {
  const cards = [
    {
      label: "Total Credentials",
      value: stats?.totalCredentials ?? 0,
      icon: KeyRound,
      hint: "Encrypted records",
    },
    {
      label: "Platforms",
      value: stats?.totalPlatforms ?? 0,
      icon: Layers,
      hint: "Distinct services",
    },
    {
      label: "Favorites",
      value: stats?.favoriteCount ?? 0,
      icon: Star,
      hint: "Starred keys",
    },
    {
      label: "Recently Updated",
      value: stats?.recentlyUpdatedCount ?? 0,
      icon: Clock,
      hint: "Last 7 days",
    },
  ];

  return (
    <section aria-label="Overview statistics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {card.label}
              </span>
              <Icon className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-100">
                {card.value}
              </span>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">{card.hint}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
