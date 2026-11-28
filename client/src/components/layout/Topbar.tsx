import { Menu } from 'lucide-react';
import { useCompany } from '@/hooks/useCompany';
import { ConnectionIndicator } from './ConnectionIndicator';

export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { data: company } = useCompany();

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-espresso-100 bg-white/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        className="rounded-md p-1.5 text-espresso-600 hover:bg-espresso-50 lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>
      <p className="truncate text-sm font-medium text-espresso-700">
        {company ? `${company.name} · ${company.city}, ${company.state}` : ' '}
      </p>
      <div className="ml-auto">
        <ConnectionIndicator />
      </div>
    </header>
  );
}
