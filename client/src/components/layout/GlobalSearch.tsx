import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Spinner } from '@/components/ui/Feedback';
import { useDismiss } from '@/hooks/useDismiss';
import { useGlobalSearch } from '@/hooks/useNavigationData';
import type { SearchHit } from '@/types';
import { cn } from '@/utils/cn';

/** Header search across employees, vendors, assets, bills, invoices, compliance and documents. ⌘K / Ctrl-K focuses it. */
export function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const search = useGlobalSearch(query);

  const hits = useMemo<SearchHit[]>(() => search.data?.groups.flatMap((g) => g.hits) ?? [], [search.data]);
  const showResults = open && query.trim().length >= 2;

  useDismiss(rootRef, open, () => setOpen(false));
  useEffect(() => setActive(0), [search.data]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (hit: SearchHit) => {
    navigate(hit.link);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showResults || hits.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = hits[active];
      if (hit) go(hit);
    }
  };

  let index = -1;
  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <label className="relative flex items-center">
        <span className="sr-only">Search records</span>
        <Search className="pointer-events-none absolute left-2.5 size-4 text-ink-subtle" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search employees, vendors, bills, assets…"
          role="combobox"
          aria-expanded={showResults}
          aria-controls="global-search-results"
          aria-activedescendant={showResults && hits[active] ? `search-hit-${hits[active]!.id}` : undefined}
          className="h-9 w-full rounded-md border border-line bg-surface-muted pl-8 pr-14 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:bg-surface focus:outline-none"
        />
        <kbd className="pointer-events-none absolute right-2 hidden rounded border border-line bg-surface px-1.5 text-[10px] font-medium text-ink-subtle sm:block">
          ⌘K
        </kbd>
      </label>

      {showResults && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[420px] overflow-y-auto rounded-md border border-line bg-surface py-1 shadow-lg"
        >
          {search.isPending ? (
            <Spinner label="Searching…" className="px-3 py-2" />
          ) : search.isError ? (
            <p className="px-3 py-2 text-sm text-critical">Search failed. Try again.</p>
          ) : hits.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink-muted">No records match “{query.trim()}”.</p>
          ) : (
            search.data?.groups.map((g) => (
              <div key={g.group} className="py-1">
                <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">{g.label}</p>
                {g.hits.map((hit) => {
                  index += 1;
                  const i = index;
                  return (
                    <button
                      key={hit.id}
                      id={`search-hit-${hit.id}`}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(hit)}
                      className={cn('flex w-full items-center gap-3 px-3 py-1.5 text-left', i === active && 'bg-accent-soft')}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{hit.title}</span>
                        <span className="block truncate text-xs text-ink-muted">{hit.subtitle}</span>
                      </span>
                      {i === active && <CornerDownLeft className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
