import { Building2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { EmptyState } from '../../components/EmptyState';

export function ClubsPlaceholderPage() {
  return (
    <AppShell
      title="Club Management"
      subtitle="Phase 2 module — Club registry, faculty advisors, and student memberships"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
        <EmptyState
          icon={Building2}
          title="Club Management Launches in Phase 2"
          badge="0 Clubs Created"
          description="In Phase 1, user governance and club leadership foundations are active. Full club creation, advisor assignment, and membership enrollment will be built in Phase 2."
        />
      </div>
    </AppShell>
  );
}
