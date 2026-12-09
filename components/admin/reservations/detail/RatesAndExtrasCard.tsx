import { AdminCard } from '@/components/admin/AdminCard';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMinor } from '@/lib/format';
import type { ReservationDetail } from '@/types/reservation.types';

export function RatesAndExtrasCard({
  reservation,
}: {
  reservation: ReservationDetail;
}) {
  return (
    <AdminCard title="Nightly rates and extras">
      <div className="space-y-5">
        <div>
          <h4 className="text-caption font-semibold tracking-wider text-muted-foreground uppercase">
            Nightly inventory rates ({reservation.nightsList.length} nights)
          </h4>
          <div className="mt-2 overflow-x-auto">
            <Table className="w-full text-left text-small">
              <TableCaption className="sr-only">
                List of nightly room rates
              </TableCaption>
              <TableHeader className="border-b border-line text-caption font-medium text-muted-foreground">
                <TableRow>
                  <TableHead scope="col" className="pb-2">
                    Date
                  </TableHead>
                  <TableHead scope="col" className="pb-2">
                    Rate rule
                  </TableHead>
                  <TableHead scope="col" className="pb-2 text-right">
                    Nightly price
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-line">
                {reservation.nightsList.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="py-2.5 font-medium text-ink">
                      {n.date}
                    </TableCell>
                    <TableCell className="py-2.5 text-caption text-muted-foreground">
                      {n.ruleName ?? 'Standard base rate'}
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-semibold text-ink">
                      {formatMinor(n.rateMinor)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {reservation.extrasList.length > 0 && (
          <div className="border-t border-line pt-3">
            <h4 className="text-caption font-semibold tracking-wider text-muted-foreground uppercase">
              Add-on extras ({reservation.extrasList.length})
            </h4>
            <div className="mt-2 overflow-x-auto">
              <Table className="w-full text-left text-small">
                <TableCaption className="sr-only">
                  List of booking add-on extras
                </TableCaption>
                <TableHeader className="border-b border-line text-caption font-medium text-muted-foreground">
                  <TableRow>
                    <TableHead scope="col" className="pb-2">
                      Item
                    </TableHead>
                    <TableHead scope="col" className="pb-2">
                      Qty
                    </TableHead>
                    <TableHead scope="col" className="pb-2">
                      Unit price
                    </TableHead>
                    <TableHead scope="col" className="pb-2 text-right">
                      Total
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-line">
                  {reservation.extrasList.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="py-2.5 font-medium text-ink">
                        {e.name}
                      </TableCell>
                      <TableCell className="py-2.5 text-muted-foreground">
                        {e.quantity}
                      </TableCell>
                      <TableCell className="py-2.5 text-muted-foreground">
                        {formatMinor(e.unitPriceMinor)}
                      </TableCell>
                      <TableCell className="py-2.5 text-right font-semibold text-ink">
                        {formatMinor(e.totalMinor)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </AdminCard>
  );
}
