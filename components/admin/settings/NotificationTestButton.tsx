'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useTestNotificationTemplate } from '@/hooks/services/admin/use-settings';

export function NotificationTestButton({
  templateKey,
}: {
  templateKey: string;
}) {
  const test = useTestNotificationTemplate();
  const [pending, setPending] = useState(false);
  return (
    <Button
      loading={pending}
      onClick={async () => {
        setPending(true);
        try {
          await test.mutateAsync([templateKey]);
          toast.add({
            title: 'Test queued',
            description: 'Check the delivery log for the service result.',
            type: 'success',
          });
        } catch {
          toast.add({
            title: ERROR_MESSAGES.TEST_COULD_NOT_BE_QUEUED,
            type: 'error',
          });
        } finally {
          setPending(false);
        }
      }}
    >
      Send sample to my email
    </Button>
  );
}
