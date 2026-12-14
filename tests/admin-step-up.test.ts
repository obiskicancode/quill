import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ServiceError } from '@/app/api/services/base.service';
import { ERROR_CODES } from '@/constants/error-codes';
import { runWithStepUp, StepUpCancelledError } from '@/lib/forms/step-up';

const required = new ServiceError('Verify your identity', 403, {
  code: ERROR_CODES.STEP_UP_REQUIRED,
});

test('retries a guarded operation once after successful verification', async () => {
  const events: string[] = [];
  const result = await runWithStepUp(
    async () => {
      events.push('action');
      if (events.length === 1) throw required;
      return 'saved';
    },
    async () => {
      events.push('verify');
      return true;
    },
  );

  assert.equal(result, 'saved');
  assert.deepEqual(events, ['action', 'verify', 'action']);
});

test('does not repeat an action after cancellation or retry a second challenge', async () => {
  let attempts = 0;
  const action = async () => {
    attempts++;
    throw required;
  };
  await assert.rejects(
    runWithStepUp(action, async () => false),
    StepUpCancelledError,
  );
  assert.equal(attempts, 1);
  await assert.rejects(
    runWithStepUp(action, async () => true),
    required,
  );
  assert.equal(attempts, 3);
});

test('ordinary permission failures skip verification and proactive verification can cancel before mutation', async () => {
  const forbidden = new ServiceError('Forbidden', 403);
  const verify = async () => {
    assert.fail('Unexpected verification');
  };
  await assert.rejects(
    runWithStepUp(async () => {
      throw forbidden;
    }, verify),
    forbidden,
  );
  await assert.rejects(
    runWithStepUp(
      async () => {
        assert.fail('Unexpected mutation');
      },
      async () => false,
      true,
    ),
    StepUpCancelledError,
  );
});
