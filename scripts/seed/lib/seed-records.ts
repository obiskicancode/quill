import type { db } from '@/db';
import { seedRecords } from '@/db/schema';

export type SeedExecutor = Pick<
  typeof db,
  'insert' | 'select' | 'execute' | 'delete' | 'update'
>;
export type SeedName = 'bootstrap' | 'demo' | 'e2e';

export async function recordSeed(
  executor: SeedExecutor,
  tableName: string,
  rowId: string,
  seedName: SeedName,
): Promise<void> {
  await executor
    .insert(seedRecords)
    .values({ tableName, rowId, seedName })
    .onConflictDoNothing();
}
