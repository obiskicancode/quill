import type { db as database } from '@/db';
import {
  parseMarkdownToRichBlocks,
  richBlocksToMarkdown,
} from '@/lib/content/markdown-sanitizer';
import { createAuditLog } from '@/lib/db/repositories/audit.repo';
import type { SitePageRevisionItem } from '@/types/content-admin.types';
import type { RichBlock } from '@/types/content.types';

type RevisionExecutor = Pick<
  typeof database,
  'select' | 'insert' | 'update' | 'delete'
>;

export const MAX_PAGE_REVISIONS = 50;

/**
 * Creates a revision record on every save and prunes revisions older than 50.
 */
export async function recordPageRevision(
  params: {
    pageId: string;
    title: string;
    body: string;
    content: Record<string, unknown>;
    editedBy?: string | null;
    note?: string | null;
  },
  executor?: RevisionExecutor,
): Promise<string> {
  const db = executor ?? (await import('@/db')).db;
  const { sitePageRevisions } = await import('@/db/schema');

  const { pageId, title, body, content, editedBy, note } = params;

  // Insert revision
  const [created] = await db
    .insert(sitePageRevisions)
    .values({
      pageId,
      title,
      body,
      content,
      editedBy: editedBy ?? null,
      note: note ?? 'Saved via admin editor',
    })
    .returning({ id: sitePageRevisions.id });

  // Prune revisions beyond the latest 50
  await prunePageRevisions(pageId, MAX_PAGE_REVISIONS, db);

  return created.id;
}

/**
 * Prunes revisions keeping strictly the most recent MAX_PAGE_REVISIONS.
 */
export async function prunePageRevisions(
  pageId: string,
  limit = MAX_PAGE_REVISIONS,
  executor?: RevisionExecutor,
): Promise<number> {
  const db = executor ?? (await import('@/db')).db;
  const { sitePageRevisions } = await import('@/db/schema');
  const { desc, eq, inArray } = await import('drizzle-orm');

  const allRevisions = await db
    .select({ id: sitePageRevisions.id })
    .from(sitePageRevisions)
    .where(eq(sitePageRevisions.pageId, pageId))
    .orderBy(desc(sitePageRevisions.createdAt));

  if (allRevisions.length <= limit) {
    return 0;
  }

  const excess = allRevisions.slice(limit);
  const idsToDelete = excess.map((r) => r.id);

  if (idsToDelete.length > 0) {
    await db
      .delete(sitePageRevisions)
      .where(inArray(sitePageRevisions.id, idsToDelete));
  }

  return idsToDelete.length;
}

/**
 * Lists the revisions for a given page with editor staff information.
 */
export async function listPageRevisions(
  pageId: string,
): Promise<SitePageRevisionItem[]> {
  const { db } = await import('@/db');
  const { sitePageRevisions, staffUsers } = await import('@/db/schema');
  const { desc, eq } = await import('drizzle-orm');

  const rows = await db
    .select({
      revision: sitePageRevisions,
      staff: {
        firstName: staffUsers.firstName,
        lastName: staffUsers.lastName,
      },
    })
    .from(sitePageRevisions)
    .leftJoin(staffUsers, eq(sitePageRevisions.editedBy, staffUsers.id))
    .where(eq(sitePageRevisions.pageId, pageId))
    .orderBy(desc(sitePageRevisions.createdAt))
    .limit(MAX_PAGE_REVISIONS);

  return rows.map(({ revision, staff }) => ({
    id: revision.id,
    pageId: revision.pageId,
    title: revision.title,
    body: revision.body,
    content: (revision.content as Record<string, unknown>) ?? null,
    editedBy: revision.editedBy,
    editorName: staff ? `${staff.firstName} ${staff.lastName}`.trim() : null,
    note: revision.note,
    createdAt: new Date(revision.createdAt).toISOString(),
  }));
}

/**
 * Restores a specific revision for a page, updating site_pages and creating a new revision.
 */
export async function restorePageRevision(params: {
  pageId: string;
  revisionId: string;
  staffUserId: string;
}): Promise<{ success: boolean; newRevisionId: string }> {
  const { db } = await import('@/db');
  const { sitePageRevisions, sitePages } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');

  const { pageId, revisionId, staffUserId } = params;

  return db.transaction(async (tx) => {
    await tx
      .select({ id: sitePages.id })
      .from(sitePages)
      .where(eq(sitePages.id, pageId))
      .for('update');
    const [revision] = await tx
      .select()
      .from(sitePageRevisions)
      .where(eq(sitePageRevisions.id, revisionId))
      .limit(1);

    if (!revision || revision.pageId !== pageId) {
      throw new Error(
        'Target revision not found or does not belong to this page.',
      );
    }

    // Update site_pages
    await tx
      .update(sitePages)
      .set({
        title: revision.title || undefined,
        content: revision.content,
        updatedAt: new Date(),
      })
      .where(eq(sitePages.id, pageId));

    // Record restoration revision
    const newRevId = await recordPageRevision(
      {
        pageId,
        title: revision.title || 'Untitled',
        body: revision.body || '',
        content: (revision.content as Record<string, unknown>) ?? {},
        editedBy: staffUserId,
        note: `Restored from revision ${revision.id.slice(0, 8)}`,
      },
      tx,
    );

    return { success: true, newRevisionId: newRevId };
  });
}

/** Saves a page and its revisions/audit record atomically. */
export async function updateAdminSitePage(params: {
  slug: string;
  expectedVersion: string;
  title: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  ogImageUrl?: string | null;
  status: 'draft' | 'published';
  bodyMarkdown: string;
  structuredContent: Record<string, unknown>;
  staffUserId: string;
  actorRole: Parameters<typeof createAuditLog>[0]['actorRole'];
  ipAddress: string;
}): Promise<
  | { kind: 'missing' }
  | { kind: 'conflict' }
  | {
      kind: 'updated';
      page: {
        id: string;
        slug: string;
        title: string;
        status: string;
        updatedAt: Date;
      };
    }
> {
  const { db } = await import('@/db');
  const { eq } = await import('drizzle-orm');
  const { sitePageRevisions, sitePages } = await import('@/db/schema');

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(sitePages)
      .where(eq(sitePages.slug, params.slug))
      .limit(1)
      .for('update');
    if (!existing) return { kind: 'missing' };
    if (
      new Date(existing.updatedAt).toISOString() !==
      new Date(params.expectedVersion).toISOString()
    ) {
      return { kind: 'conflict' };
    }

    const previous = (existing.content ?? {}) as Record<string, unknown>;
    const parsedBlocks = parseMarkdownToRichBlocks(params.bodyMarkdown);
    const content = {
      ...previous,
      body: parsedBlocks,
      bodyMarkdown: params.bodyMarkdown,
      structured: params.structuredContent,
    };
    const [priorRevision] = await tx
      .select({ id: sitePageRevisions.id })
      .from(sitePageRevisions)
      .where(eq(sitePageRevisions.pageId, existing.id))
      .limit(1);
    if (!priorRevision) {
      const legacyBody =
        (previous.page as { body?: RichBlock[] } | undefined)?.body ?? [];
      await recordPageRevision(
        {
          pageId: existing.id,
          title: existing.title,
          body:
            typeof previous.bodyMarkdown === 'string'
              ? previous.bodyMarkdown
              : richBlocksToMarkdown(
                  (previous.body ?? legacyBody) as RichBlock[],
                ),
          content: previous,
          editedBy: params.staffUserId,
          note: 'Snapshot before save',
        },
        tx,
      );
    }

    const [updated] = await tx
      .update(sitePages)
      .set({
        title: params.title,
        metaTitle: params.metaTitle ?? null,
        metaDescription: params.metaDescription ?? null,
        ogImageUrl: params.ogImageUrl ?? null,
        status: params.status,
        content,
        publishedAt:
          params.status === 'published' ? new Date() : existing.publishedAt,
        updatedAt: new Date(),
      })
      .where(eq(sitePages.id, existing.id))
      .returning();
    await recordPageRevision(
      {
        pageId: existing.id,
        title: params.title,
        body: params.bodyMarkdown,
        content,
        editedBy: params.staffUserId,
        note: `Updated via admin page editor (${params.status})`,
      },
      tx,
    );
    await createAuditLog(
      {
        actorId: params.staffUserId,
        actorRole: params.actorRole,
        action: 'content.page.update',
        entity: 'site_page',
        entityId: existing.id,
        changes: {
          slug: params.slug,
          title: params.title,
          status: params.status,
          bodyLength: params.bodyMarkdown.length,
        },
        ipAddress: params.ipAddress,
      },
      tx,
    );
    return { kind: 'updated', page: updated };
  });
}
