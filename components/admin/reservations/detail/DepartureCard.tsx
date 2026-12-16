import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { AdminCard } from '@/components/admin/AdminCard';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatMinorExact as money } from '@/lib/format';
import type { DepartureInput } from '@/schemas/departure.schema';
import type { ReservationDetail } from '@/types/reservation.types';

export function DepartureCard({
  stay,
  manager,
  done,
}: {
  stay: ReservationDetail;
  manager: boolean;
  done: () => void;
}) {
  const cache = useQueryClient();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [credit, setCredit] = useState(false);
  const mutation = useMutation({
    mutationFn: async (input: DepartureInput) => {
      const response = await adminService.checkOutReservation(stay.id, input);
      if (!response.data?.row)
        throw new Error('Checkout failed. Refresh the reservation.');
    },
    onSuccess: () => {
      void cache.invalidateQueries();
      done();
    },
  });
  const record = stay.departure;
  if (record)
    return (
      <AdminCard title="Departure">
        <p>
          Checked out {record.date} · Agreed total {money(record.originalMinor)}
        </p>
        {record.adjustment?.lines.map((l) => (
          <p key={l.date}>
            {l.date} · −{money(l.amountMinor)}
          </p>
        ))}
        <p>{record.adjustment?.reason}</p>
        {record.refundMinor > 0 && (
          <p>Refund requested {money(record.refundMinor)}</p>
        )}
        {record.credit && (
          <p>
            Credit approved for {record.credit.payer} ·{' '}
            {stay.balanceMinor > 0 &&
            stay.hotelToday &&
            record.credit.dueDate < stay.hotelToday
              ? 'Overdue since'
              : 'Due'}{' '}
            {record.credit.dueDate} · {record.credit.reason} · Outstanding{' '}
            {money(stay.balanceMinor)}
          </p>
        )}
      </AdminCard>
    );
  const unused = stay.nightsList.filter(
    (n) => stay.hotelToday && n.date >= stay.hotelToday,
  );
  const lines = unused
    .map((n) => ({
      date: n.date,
      amountMinor: Math.round(Number(amounts[n.date] || 0) * 100),
    }))
    .filter((l) => l.amountMinor > 0);
  const reduction = lines.reduce((a, l) => a + l.amountMinor, 0);
  const balance =
    stay.totalMinor -
    reduction -
    stay.amountPaidMinor +
    stay.amountRefundedMinor;
  return (
    <AdminCard title="Check out">
      <form
        className="space-y-3 text-small"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const field = (key: string) => String(data.get(key) ?? '').trim();
          mutation.mutate({
            version: stay.updatedAt,
            adjustment: lines.length
              ? { lines, reason: field('adjustment') }
              : undefined,
            credit:
              balance > 0 && credit
                ? {
                    payer: field('payer'),
                    reason: field('reason'),
                    dueDate: field('dueDate'),
                  }
                : undefined,
          });
        }}
      >
        <p>
          Checkout releases the room. The agreed charge of{' '}
          {money(stay.totalMinor)} remains unless a manager or owner approves an
          adjustment.
        </p>
        {manager && unused.length > 0 && (
          <fieldset>
            <legend>Adjust unused nights</legend>
            {unused.map((n) => (
              <label key={n.date} className="block">
                {n.date} · Reduction in NGN up to {money(n.rateMinor)}
                <Input
                  type="number"
                  min="0"
                  max={n.rateMinor / 100}
                  step="0.01"
                  value={amounts[n.date] ?? ''}
                  onChange={(e) =>
                    setAmounts({ ...amounts, [n.date]: e.target.value })
                  }
                />
              </label>
            ))}
          </fieldset>
        )}
        {lines.length > 0 && (
          <label>
            Adjustment reason
            <Input required minLength={3} maxLength={500} name="adjustment" />
          </label>
        )}
        <p>
          Total {money(stay.totalMinor - reduction)} ·{' '}
          {balance < 0 ? 'Refund to request' : 'Outstanding'}{' '}
          {money(Math.abs(balance))}
        </p>
        {balance > 0 &&
          (manager ? (
            <>
              <label>
                <Checkbox checked={credit} onCheckedChange={setCredit} />{' '}
                Approve credit for the outstanding balance
              </label>
              {credit && (
                <>
                  <label>
                    Responsible payer
                    <Input
                      name="payer"
                      required
                      minLength={2}
                      maxLength={160}
                    />
                  </label>
                  <label>
                    Due date
                    <Input
                      type="date"
                      min={stay.hotelToday}
                      name="dueDate"
                      required
                    />
                  </label>
                  <label>
                    Credit reason
                    <Input
                      name="reason"
                      required
                      minLength={3}
                      maxLength={500}
                    />
                  </label>
                </>
              )}
            </>
          ) : (
            <p>Collect payment or request manager approval.</p>
          ))}
        {mutation.error && <p role="alert">{mutation.error.message}</p>}
        <Button
          type="submit"
          disabled={
            mutation.isPending ||
            mutation.isSuccess ||
            reduction > stay.totalMinor ||
            (balance > 0 && !credit)
          }
        >
          Confirm checkout
        </Button>
      </form>
    </AdminCard>
  );
}
