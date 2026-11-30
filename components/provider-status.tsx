import { providerConfig } from "@/lib/adapters/config";

/** Header chip: which AI services are live and which fell back because an API key is not set. */
export function ProviderStatus() {
  const { services } = providerConfig();
  const liveCount = services.filter((s) => s.live).length;
  const label = liveCount === 0 ? "Demo mode: no API keys" : liveCount === services.length ? "Live: all APIs" : `Live: ${liveCount} of ${services.length} APIs`;
  return (
    <details className="group relative">
      <summary
        className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/15 [&::-webkit-details-marker]:hidden"
        data-testid="provider-status"
      >
        <span aria-hidden className={`size-2 rounded-full ${liveCount === 0 ? "bg-haldi" : "bg-[#6fd3a2]"}`} />
        <span className="hidden sm:inline">{label}</span>
        <span className="sm:hidden" aria-hidden>{liveCount === 0 ? "Demo mode" : `Live ${liveCount}/${services.length}`}</span>
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-[0_18px_40px_-16px_rgb(20_26_60/0.45)]">
        <p className="font-display text-base font-semibold">Services</p>
        <ul className="mt-3 divide-y">
          {services.map((s) => (
            <li key={s.service} className="flex items-start gap-3 py-2">
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${s.live ? "bg-ok" : "bg-haldi"}`} />
              <span className="min-w-0">
                <span className="font-medium">{s.service}</span>
                <span className="block text-xs text-muted-foreground">{s.live ? `${s.provider} API` : s.note}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Add a key to .env (see .env.example) and restart. Keys are detected automatically and stay on the server.</p>
      </div>
    </details>
  );
}
