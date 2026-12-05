import {
  AlertCircle,
  CheckCircle,
  Clock,
  Inbox,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';

import type { EnquiryStatus } from '@/types/enquiries-admin.types';

interface EnquiryStatusBadgeProps {
  status: EnquiryStatus;
  isOverdue?: boolean;
  className?: string;
}

export function EnquiryStatusBadge({
  status,
  isOverdue,
  className = '',
}: EnquiryStatusBadgeProps) {
  let badgeConfig = {
    label: 'New',
    bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    icon: Inbox,
  };

  switch (status) {
    case 'replied':
      badgeConfig = {
        label: 'Replied',
        bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
        icon: MailCheck,
      };
      break;
    case 'converted':
      badgeConfig = {
        label: 'Converted',
        bg: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
        icon: CheckCircle,
      };
      break;
    case 'closed':
      badgeConfig = {
        label: 'Closed',
        bg: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
        icon: Clock,
      };
      break;
    case 'spam':
      badgeConfig = {
        label: 'Spam',
        bg: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
        icon: ShieldAlert,
      };
      break;
    case 'new':
    default:
      badgeConfig = {
        label: 'New',
        bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
        icon: Inbox,
      };
      break;
  }

  const Icon = badgeConfig.icon;

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${badgeConfig.bg}`}
      >
        <Icon className="size-3 shrink-0" aria-hidden="true" />
        <span>{badgeConfig.label}</span>
      </span>

      {isOverdue && status === 'new' && (
        <span
          className="inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/15 px-2 py-0.5 text-xs font-bold text-destructive dark:bg-destructive/25 dark:text-destructive-on-dark"
          title="Unanswered for more than 24 hours"
        >
          <AlertCircle
            className="size-3 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <span>Overdue</span>
        </span>
      )}
    </div>
  );
}
