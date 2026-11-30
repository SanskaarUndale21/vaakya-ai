import { providerConfig } from "@/lib/adapters/config";

/** Header chip: which AI services are live and which fell back because an API key is not set. */
export function ProviderStatus() {
  const { services } = providerConfig();
  const liveCount = services.filter((s) => s.live).length;
  const label = liveCount === 0 ? "Demo mode: no API keys" : liveCount === services.length ? "Live: all APIs" : `Live: ${liveCount} of ${services.length} APIs`;
  return (
    <details className="relative">
      <summary
        className={`cursor-pointer list-none rounded-full border px-2.5 py-0.5 text-xs font-medium ${
          liveCount === 0 ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100" : "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100"
        }`}
        data-testid="provider-status"
      >
        {label}
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-80 rounded-lg border bg-card p-3 text-xs shadow-lg">
        <ul className="space-y-2">
          {services.map((s) => (
            <li key={s.service} className="flex gap-2">
              <span aria-hidden className={s.live ? "text-emerald-600" : "text-amber-600"}>●</span>
              <span>
                <span className="font-medium">{s.service}:</span> {s.live ? `${s.provider} API` : s.note}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-muted-foreground">Add a key to .env (see .env.example) and restart. Keys are detected automatically and stay on the server.</p>
      </div>
    </details>
  );
}
