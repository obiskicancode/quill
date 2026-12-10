import {
  AlertCircle,
  CheckCircle,
  Clock,
  Inbox,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';

import { Badge, type BadgeVariant } from '@/components/ui/badge';
import type { EnquiryStatus } from '@/types/enquiries-admin.types';

const statuses = {
  new: { label: 'New', variant: 'info', icon: Inbox },
  replied: { label: 'Replied', variant: 'success', icon: MailCheck },
  converted: { label: 'Converted', variant: 'success', icon: CheckCircle },
  closed: { label: 'Closed', variant: 'neutral', icon: Clock },
  spam: { label: 'Spam', variant: 'destructive', icon: ShieldAlert },
} satisfies Record<
  EnquiryStatus,
  { label: string; variant: BadgeVariant; icon: typeof Inbox }
>;

export function EnquiryStatusBadge({
  status,
  isOverdue,
  className = '',
}: {
  status: EnquiryStatus;
  isOverdue?: boolean;
  className?: string;
}) {
  const { label, variant, icon: Icon } = statuses[status];
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <Badge variant={variant} className="h-auto min-h-6 text-small">
        <Icon aria-hidden />
        {label}
      </Badge>
      {isOverdue && status === 'new' && (
        <Badge
          variant="warning"
          className="h-auto min-h-6 text-small"
          title="Unanswered for more than 24 hours"
        >
          <AlertCircle aria-hidden />
          Overdue
        </Badge>
      )}
    </span>
  );
}
