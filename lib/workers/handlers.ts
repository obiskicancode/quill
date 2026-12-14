import { ERROR_MESSAGES } from '@/constants/error-messages';

import {
  expireStaleChanges,
  expireStaleHolds,
  prepareExpiry,
  preparePaymentVerification,
} from '../booking/lifecycle';
import { queueArrivalReminders } from '../notifications/guest-events';
import { prepareNotification } from '../notifications/worker';
import { prepareProviderRefund } from '../payments/refund-worker';
import { prunePublicImages } from '../storage/public-image-cleanup';
import { runJobs } from './jobs';
import type { QueueHandlers } from './queue';
import { executeTask } from './tasks';

export const taskHandlers: QueueHandlers = {
  notifications: (job) =>
    executeTask(
      job.data,
      (task) => prepareNotification(task.recordId),
      'notification',
    ),
  refunds: (job) =>
    executeTask(
      job.data,
      (task) => prepareProviderRefund(task.recordId),
      'refund',
    ),
  payments: (job) =>
    executeTask(
      job.data,
      (task) => preparePaymentVerification(task.recordId),
      'payment',
    ),
  lifecycle: async (job) => {
    if (job.name === 'maintenance')
      return runJobs({
        expiredHolds: () => expireStaleHolds(),
        expiredChanges: () => expireStaleChanges(),
        arrivalReminders: () => queueArrivalReminders(),
        detachedPublicImages: () => prunePublicImages(),
      });
    if (!['hold-expiry', 'change-expiry'].includes(job.name))
      throw new Error(ERROR_MESSAGES.INVALID_LIFECYCLE_JOB_KIND);
    return executeTask(
      job.data,
      (task) =>
        prepareExpiry(
          task.kind as 'hold-expiry' | 'change-expiry',
          task.recordId,
        ),
      job.name as 'hold-expiry' | 'change-expiry',
    );
  },
};
