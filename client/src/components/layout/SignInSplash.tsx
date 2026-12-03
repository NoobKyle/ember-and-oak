import { Check, Lock, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentUser } from '@/hooks/useNavigationData';
import { healthService } from '@/services/healthService';
import { cn } from '@/utils/cn';

/**
 * Simulated sign-in splash. There is no real authentication yet; this plays a short,
 * hands-free "auto login" the first time the app is opened after the API server starts.
 * Add ?splash=1 to the URL to replay it.
 */

const BOOT_KEY = 'eo.splash.serverBoot';
const SESSION_KEY = 'eo.splash.seen';

const STEPS = ['Verifying credentials', 'Loading Ember & Oak Coffee Co.', 'Opening today’s books'];

// Timeline in milliseconds (total ≈ 4.9 s).
const T = { emailStart: 350, charMs: 34, passStart: 1500, dotMs: 45, press: 2050, steps: [2300, 2850, 3400], welcome: 3950, fade: 4500, done: 4900 };

const read = (store: () => Storage, key: string) => { try { return store().getItem(key); } catch { return null; } };
const write = (store: () => Storage, key: string, value: string) => { try { store().setItem(key, value); } catch { /* storage unavailable */ } };

/**
 * Decides whether to play: once per API server start (boot time = now − uptime).
 * Memoized per page load so React StrictMode's double-run of effects can't record
 * the boot as "seen" before the splash renders.
 */
let decision: Promise<'play' | 'skip'> | null = null;
function decide(): Promise<'play' | 'skip'> {
  decision ??= (async () => {
    if (new URLSearchParams(window.location.search).has('splash')) return 'play';
    try {
      const h = await healthService.getHealth();
      const boot = Date.parse(h.timestamp) - h.uptimeSeconds * 1000;
      const seen = Number(read(() => localStorage, BOOT_KEY));
      const fresh = !seen || Math.abs(seen - boot) > 10_000;
      if (fresh) write(() => localStorage, BOOT_KEY, String(boot));
      return fresh ? 'play' : 'skip';
    } catch {
      // API unreachable: fall back to once per browser session.
      const seen = read(() => sessionStorage, SESSION_KEY);
      write(() => sessionStorage, SESSION_KEY, '1');
      return seen ? 'skip' : 'play';
    }
  })();
  return decision;
}

function useShouldPlay(): 'checking' | 'play' | 'skip' {
  const [state, setState] = useState<'checking' | 'play' | 'skip'>('checking');
  useEffect(() => {
    let active = true;
    void decide().then((d) => { if (active) setState(d); });
    return () => { active = false; };
  }, []);
  return state;
}

export function SignInSplash() {
  const decision = useShouldPlay();
  const me = useCurrentUser();
  const [t, setT] = useState(0);
  const [gone, setGone] = useState(false);
  const email = me.data?.email ?? 'tendai@emberandoak.example';
  const first = me.data?.firstName ?? 'Tendai';

  useEffect(() => {
    if (decision !== 'play') return;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const elapsed = performance.now() - start;
      setT(elapsed);
      if (elapsed < T.done) raf = requestAnimationFrame(tick);
      else setGone(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [decision]);

  if (decision === 'skip' || gone) return null;
  // While deciding, hold a plain cover so the app doesn't flash underneath (usually a few ms).
  if (decision === 'checking') return <div className="fixed inset-0 z-[100] bg-espresso-800" aria-hidden />;

  const typed = email.slice(0, Math.max(0, Math.floor((t - T.emailStart) / T.charMs)));
  const dots = Math.min(10, Math.max(0, Math.floor((t - T.passStart) / T.dotMs)));
  const pressed = t >= T.press && t < T.press + 180;
  const signingIn = t >= T.press;
  const stepIndex = T.steps.filter((s) => t >= s).length - 1;
  const welcome = t >= T.welcome;
  const progress = Math.min(100, Math.max(0, ((t - T.steps[0]!) / (T.welcome - T.steps[0]!)) * 100));
  const caretEmail = t >= T.emailStart && t < T.passStart;
  const caretPass = t >= T.passStart && t < T.press;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={welcome ? `Signed in. Welcome back, ${first}.` : 'Signing in to Ember & Oak'}
      className={cn('fixed inset-0 z-[100] flex items-center justify-center bg-espresso-800 px-4 transition-opacity duration-400 motion-reduce:transition-none', t >= T.fade ? 'opacity-0' : 'opacity-100')}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(166,124,82,0.25),transparent_60%)]" aria-hidden />
      <div className={cn('relative w-full max-w-sm transition-all duration-500 motion-reduce:transition-none', t > 60 ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0')}>
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="/logo-mark.svg" alt="" className="size-16 drop-shadow" />
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-white">Ember &amp; Oak</h1>
          <p className="text-sm text-oak-500">Back office · Coffee Co., Dallas</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-surface p-6 shadow-2xl">
          {!welcome ? (
            <>
              <p className="text-sm font-medium text-ink">Sign in</p>
              <label className="mt-4 block text-xs font-medium text-ink-muted" htmlFor="splash-email">Email</label>
              <div className={cn('mt-1 flex h-10 items-center gap-2 rounded-md border px-3 text-sm', caretEmail ? 'border-accent ring-2 ring-accent/20' : 'border-line-strong')}>
                <Mail className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                <span id="splash-email" className="truncate text-ink">{typed}</span>
                {caretEmail && <span className="-ml-1.5 h-4 w-px animate-pulse bg-ink" aria-hidden />}
              </div>
              <label className="mt-3 block text-xs font-medium text-ink-muted" htmlFor="splash-pass">Password</label>
              <div className={cn('mt-1 flex h-10 items-center gap-2 rounded-md border px-3 text-sm', caretPass ? 'border-accent ring-2 ring-accent/20' : 'border-line-strong')}>
                <Lock className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                <span id="splash-pass" className="tracking-[0.25em] text-ink">{'•'.repeat(dots)}</span>
                {caretPass && <span className="-ml-1.5 h-4 w-px animate-pulse bg-ink" aria-hidden />}
              </div>
              <div className={cn('mt-5 flex h-10 items-center justify-center rounded-md text-sm font-medium text-white transition-transform', signingIn ? 'bg-accent-strong' : 'bg-accent', pressed && 'scale-[0.98]')}>
                {signingIn ? 'Signing in…' : 'Sign in'}
              </div>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${signingIn ? progress : 0}%` }} />
              </div>
              <ul className="mt-3 min-h-[4.25rem] space-y-1 text-xs">
                {STEPS.map((s, i) => (
                  <li key={s} className={cn('flex items-center gap-2 transition-opacity duration-300', i <= stepIndex ? 'opacity-100' : 'opacity-0')}>
                    {i < stepIndex ? <Check className="size-3.5 text-good" aria-hidden /> : <span className="size-3.5 animate-spin rounded-full border-2 border-accent/30 border-t-accent motion-reduce:animate-none" aria-hidden />}
                    <span className={i < stepIndex ? 'text-ink-muted' : 'text-ink'}>{s}{i === 2 && me.data?.businessDate ? ` · ${new Date(`${me.data.businessDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : ''}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-good-soft"><Check className="size-6 text-good" aria-hidden /></span>
              <p className="mt-3 text-lg font-semibold text-ink">Welcome back, {first}</p>
              <p className="mt-1 text-sm text-ink-muted">Signed in as {email}</p>
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-[11px] text-white/40">Demo sign-in · no password is checked</p>
      </div>
    </div>
  );
}
