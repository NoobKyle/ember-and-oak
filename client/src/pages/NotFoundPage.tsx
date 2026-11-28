import { Coffee } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/ui/EmptyState';

export function NotFoundPage() {
  return (
    <EmptyState
      icon={Coffee}
      title="Page not found"
      message="This page doesn't exist yet. It may belong to a module that hasn't launched."
      action={
        <Link to="/" className="text-sm font-medium text-ember-600 hover:underline">
          Back to dashboard
        </Link>
      }
    />
  );
}
