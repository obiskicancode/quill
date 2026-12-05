import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';

import { db } from '@/db';
import {
  auditLogs,
  enquiries,
  enquiryNotes,
  enquiryReplies,
  notificationLogs,
  reservations,
  roomTypes,
  staffUsers,
} from '@/db/schema';
import {
  claimIdempotency,
  finishIdempotency,
  releaseIdempotency,
} from '@/lib/db/repositories/idempotency.repo';
import { sanitizeEmailHeader } from '@/lib/enquiries/template-resolver';
import type {
  EnquiryAnonymiseInput,
  EnquiryBulkActionInput,
  EnquiryListQueryParams,
  EnquiryUpdateInput,
} from '@/schemas/enquiries-admin.schema';
import type {
  EnquiryDetailDTO,
  EnquiryListItemDTO,
  EnquiryListResponse,
  EnquiryNeighborsDTO,
  EnquiryStatus,
  EnquiryTabCounts,
  EnquiryTimelineItem,
  EnquiryType,
  RelatedEnquiryItem,
  RelatedReservationItem,
} from '@/types/enquiries-admin.types';

function enquiryWhere(params: EnquiryListQueryParams, currentUserId: string) {
  const {
    tab,
    q,
    type,
    assignedTo,
    from,
    to,
    checkInFrom,
    checkInTo,
    overdue,
  } = params;

  // 1. Build where conditions
  const conditions = [];

  // Tab filter
  if (tab === 'spam') {
    conditions.push(eq(enquiries.isSpam, true));
  } else {
    conditions.push(eq(enquiries.isSpam, false));
    if (tab === 'new') conditions.push(eq(enquiries.status, 'new'));
    else if (tab === 'replied')
      conditions.push(eq(enquiries.status, 'replied'));
    else if (tab === 'converted')
      conditions.push(eq(enquiries.status, 'converted'));
    else if (tab === 'closed') conditions.push(eq(enquiries.status, 'closed'));
  }

  // Search filter
  if (q && q.trim()) {
    const term = `%${q.trim()}%`;
    conditions.push(
      or(
        ilike(enquiries.name, term),
        ilike(enquiries.email, term),
        ilike(enquiries.phone, term),
        ilike(enquiries.subject, term),
        ilike(enquiries.message, term),
      ),
    );
  }

  // Type filter
  if (type && type.length > 0) {
    conditions.push(
      inArray(
        enquiries.type,
        type as (
          | 'booking_enquiry'
          | 'general'
          | 'group_booking'
          | 'event_conference'
          | 'corporate'
          | 'complaint_feedback'
        )[],
      ),
    );
  }

  // Assignee filter
  if (assignedTo) {
    if (assignedTo === 'me') {
      conditions.push(eq(enquiries.assignedTo, currentUserId));
    } else if (assignedTo === 'unassigned') {
      conditions.push(isNull(enquiries.assignedTo));
    } else {
      conditions.push(eq(enquiries.assignedTo, assignedTo));
    }
  }

  // Date received range
  if (from) {
    conditions.push(gte(enquiries.createdAt, new Date(`${from}T00:00:00Z`)));
  }
  if (to) {
    conditions.push(lte(enquiries.createdAt, new Date(`${to}T23:59:59Z`)));
  }

  // Requested check-in range
  if (checkInFrom) {
    conditions.push(gte(enquiries.checkIn, checkInFrom));
  }
  if (checkInTo) {
    conditions.push(lte(enquiries.checkIn, checkInTo));
  }

  // Overdue filter: unanswered for more than 24 hours
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000);
  if (overdue) {
    conditions.push(
      and(
        eq(enquiries.status, 'new'),
        eq(enquiries.isSpam, false),
        lte(enquiries.createdAt, twentyFourHoursAgo),
      ),
    );
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

/**
 * Lists enquiries for the admin inbox with filters, pagination, duplicate detection, and tab counts.
 */
export async function listAdminEnquiries(
  params: EnquiryListQueryParams,
  currentUserId: string,
): Promise<EnquiryListResponse> {
  const { page, pageSize, sort, order } = params;
  const whereClause = enquiryWhere(params, currentUserId);
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000);

  // 2. Count total rows matching criteria
  const [totalRes] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(enquiries)
    .where(whereClause);
  const total = totalRes?.count ?? 0;

  // 3. Sorting
  const sortDirection = order === 'asc' ? asc : desc;
  let sortColumn;
  if (sort === 'status') sortColumn = enquiries.status;
  else if (sort === 'checkIn') sortColumn = enquiries.checkIn;
  else sortColumn = enquiries.createdAt;

  // 4. Fetch page items with assigned staff
  const offset = (page - 1) * pageSize;
  const rows = await db
    .select({
      duplicateCount: sql<number>`(select count(*)::int from enquiries dup
        where dup.id <> ${enquiries.id} and dup.created_at >= now() - interval '7 days'
        and ${enquiries.anonymisedAt} is null and dup.anonymised_at is null
        and (dup.email = ${enquiries.email} or (dup.phone is not null and dup.phone = ${enquiries.phone})))`,
      enquiry: enquiries,
      assigneeFirstName: staffUsers.firstName,
      assigneeLastName: staffUsers.lastName,
      assigneeRole: staffUsers.role,
    })
    .from(enquiries)
    .leftJoin(staffUsers, eq(enquiries.assignedTo, staffUsers.id))
    .where(whereClause)
    .orderBy(sortDirection(sortColumn), desc(enquiries.id))
    .limit(pageSize)
    .offset(offset);

  // 5. Compute duplicate hints (< 7 days) for the fetched batch
  const items: EnquiryListItemDTO[] = rows.map(
    ({
      duplicateCount,
      enquiry,
      assigneeFirstName,
      assigneeLastName,
      assigneeRole,
    }) => {
      const isOverdue =
        enquiry.status === 'new' &&
        !enquiry.isSpam &&
        new Date(enquiry.createdAt) < twentyFourHoursAgo;

      return {
        id: enquiry.id,
        type: enquiry.type as EnquiryType,
        name: enquiry.name,
        email: enquiry.email,
        phone: enquiry.phone,
        subject: enquiry.subject,
        message: enquiry.message,
        checkIn: enquiry.checkIn,
        checkOut: enquiry.checkOut,
        guests: enquiry.guests,
        roomTypeInterest: enquiry.roomTypeInterest,
        status: enquiry.status as EnquiryStatus,
        isSpam: enquiry.isSpam,
        isOverdue,
        readAt: enquiry.readAt ? enquiry.readAt.toISOString() : null,
        assignedTo: enquiry.assignedTo
          ? {
              id: enquiry.assignedTo,
              name:
                `${assigneeFirstName ?? ''} ${assigneeLastName ?? ''}`.trim() ||
                'Staff Member',
              role: assigneeRole ?? 'staff',
            }
          : null,
        duplicateCount,
        createdAt: enquiry.createdAt.toISOString(),
        updatedAt: enquiry.updatedAt.toISOString(),
      };
    },
  );

  // 6. Compute tab counts
  const [countsRes] = await db
    .select({
      newCount: sql<number>`count(*) filter (where status = 'new' and is_spam = false)::int`,
      repliedCount: sql<number>`count(*) filter (where status = 'replied' and is_spam = false)::int`,
      convertedCount: sql<number>`count(*) filter (where status = 'converted' and is_spam = false)::int`,
      closedCount: sql<number>`count(*) filter (where status = 'closed' and is_spam = false)::int`,
      allCount: sql<number>`count(*) filter (where is_spam = false)::int`,
      spamCount: sql<number>`count(*) filter (where is_spam = true)::int`,
    })
    .from(enquiries);

  const counts: EnquiryTabCounts = {
    new: countsRes?.newCount ?? 0,
    replied: countsRes?.repliedCount ?? 0,
    converted: countsRes?.convertedCount ?? 0,
    closed: countsRes?.closedCount ?? 0,
    all: countsRes?.allCount ?? 0,
    spam: countsRes?.spamCount ?? 0,
  };

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    counts,
  };
}

/**
 * Returns live count of new enquiries for the admin shell sidebar badge.
 */
export async function getNewEnquiriesBadgeCount(): Promise<number> {
  const [res] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(enquiries)
    .where(and(eq(enquiries.status, 'new'), eq(enquiries.isSpam, false)));
  return res?.count ?? 0;
}

/** Loads the database fields needed by the admin availability check. */
export async function getAdminEnquiryAvailabilityData(id: string) {
  const [row] = await db
    .select({
      id: enquiries.id,
      checkIn: enquiries.checkIn,
      checkOut: enquiries.checkOut,
      guests: enquiries.guests,
      roomTypeInterest: enquiries.roomTypeInterest,
    })
    .from(enquiries)
    .where(eq(enquiries.id, id))
    .limit(1);
  return row ?? null;
}

/** Lists active staff eligible for enquiry assignment. */
export async function listActiveEnquiryStaff() {
  return db
    .select({
      id: staffUsers.id,
      firstName: staffUsers.firstName,
      lastName: staffUsers.lastName,
      role: staffUsers.role,
    })
    .from(staffUsers)
    .where(eq(staffUsers.isActive, true))
    .orderBy(asc(staffUsers.firstName));
}

/**
 * Loads enquiry detail, unified timeline, and related history.
 */
export async function getAdminEnquiryDetail(
  id: string,
): Promise<EnquiryDetailDTO | null> {
  const [row] = await db
    .select({
      enquiry: enquiries,
      assigneeFirstName: staffUsers.firstName,
      assigneeLastName: staffUsers.lastName,
      assigneeRole: staffUsers.role,
    })
    .from(enquiries)
    .leftJoin(staffUsers, eq(enquiries.assignedTo, staffUsers.id))
    .where(eq(enquiries.id, id))
    .limit(1);

  if (!row) return null;
  const { enquiry, assigneeFirstName, assigneeLastName, assigneeRole } = row;

  // Mark read if it was unread
  if (!enquiry.readAt) {
    await db
      .update(enquiries)
      .set({ readAt: new Date() })
      .where(eq(enquiries.id, id));
  }

  // Calculate nights
  let nights: number | null = null;
  if (enquiry.checkIn && enquiry.checkOut) {
    const d1 = new Date(enquiry.checkIn).getTime();
    const d2 = new Date(enquiry.checkOut).getTime();
    nights = Math.max(1, Math.round((d2 - d1) / (24 * 3600 * 1000)));
  }

  // Fetch converted reservation if present
  let convertedReservation = null;
  const resId = enquiry.reservationId || enquiry.convertedReservationId;
  if (resId) {
    const [res] = await db
      .select({
        id: reservations.id,
        reference: reservations.reference,
        status: reservations.status,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        roomTypeName: roomTypes.name,
      })
      .from(reservations)
      .leftJoin(roomTypes, eq(reservations.roomTypeId, roomTypes.id))
      .where(eq(reservations.id, resId))
      .limit(1);

    if (res) {
      convertedReservation = {
        id: res.id,
        reference: res.reference,
        status: res.status,
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        roomTypeName: res.roomTypeName || 'Deluxe Room',
      };
    }
  }

  // Fetch replies
  const replies = await db
    .select({
      reply: enquiryReplies,
      staffFirstName: staffUsers.firstName,
      staffLastName: staffUsers.lastName,
      staffRole: staffUsers.role,
    })
    .from(enquiryReplies)
    .leftJoin(staffUsers, eq(enquiryReplies.staffUserId, staffUsers.id))
    .where(eq(enquiryReplies.enquiryId, id))
    .orderBy(asc(enquiryReplies.createdAt));

  // Fetch notes
  const notes = await db
    .select({
      note: enquiryNotes,
      staffFirstName: staffUsers.firstName,
      staffLastName: staffUsers.lastName,
      staffRole: staffUsers.role,
    })
    .from(enquiryNotes)
    .leftJoin(staffUsers, eq(enquiryNotes.staffUserId, staffUsers.id))
    .where(eq(enquiryNotes.enquiryId, id))
    .orderBy(asc(enquiryNotes.createdAt));

  // Build unified chronological timeline
  const timeline: EnquiryTimelineItem[] = [];

  // Original guest enquiry
  timeline.push({
    id: `orig-${enquiry.id}`,
    kind: 'original',
    createdAt: enquiry.createdAt.toISOString(),
    authorName: enquiry.name,
    authorRole: 'Guest',
    body: enquiry.message,
    isStaffOnly: false,
  });

  const deliveryLogs = await db
    .select({ id: notificationLogs.id, status: notificationLogs.status })
    .from(notificationLogs)
    .where(
      inArray(
        notificationLogs.id,
        replies.map((r) => r.reply.id),
      ),
    );
  const deliveryStatus = new Map(
    deliveryLogs.map((log) => [log.id, log.status]),
  );
  // Replies
  for (const r of replies) {
    const channel = (r.reply.sentVia || r.reply.channel || 'email') as
      'email' | 'whatsapp';
    timeline.push({
      id: r.reply.id,
      kind: 'reply',
      createdAt: r.reply.createdAt.toISOString(),
      authorName:
        `${r.staffFirstName ?? ''} ${r.staffLastName ?? ''}`.trim() ||
        'Staff Member',
      authorRole: r.staffRole || 'Staff',
      channel,
      deliveryStatus:
        channel === 'email' ? (deliveryStatus.get(r.reply.id) ?? null) : null,
      body: r.reply.message,
      isStaffOnly: false,
    });
  }

  // Notes
  for (const n of notes) {
    timeline.push({
      id: n.note.id,
      kind: 'note',
      createdAt: n.note.createdAt.toISOString(),
      authorName:
        `${n.staffFirstName ?? ''} ${n.staffLastName ?? ''}`.trim() ||
        'Staff Member',
      authorRole: n.staffRole || 'Staff',
      body: n.note.body || n.note.note,
      isStaffOnly: true,
    });
  }

  // Sort timeline chronologically
  timeline.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  // Fetch related enquiries (same email or phone, excluding current id)
  const relatedFilters = [eq(enquiries.email, enquiry.email)];
  if (enquiry.phone) {
    relatedFilters.push(eq(enquiries.phone, enquiry.phone));
  }

  const relatedEnqRows = await db
    .select({
      id: enquiries.id,
      subject: enquiries.subject,
      type: enquiries.type,
      status: enquiries.status,
      createdAt: enquiries.createdAt,
    })
    .from(enquiries)
    .where(and(ne(enquiries.id, id), or(...relatedFilters)!))
    .orderBy(desc(enquiries.createdAt))
    .limit(10);

  const relatedEnquiries: RelatedEnquiryItem[] = relatedEnqRows.map((r) => ({
    id: r.id,
    subject: r.subject,
    type: r.type as EnquiryType,
    status: r.status as EnquiryStatus,
    createdAt: r.createdAt.toISOString(),
  }));

  // Fetch related reservations (matching email or phone)
  const resFilters = [eq(reservations.guestEmail, enquiry.email)];
  if (enquiry.phone) {
    resFilters.push(eq(reservations.guestPhone, enquiry.phone));
  }

  const relatedResRows = await db
    .select({
      id: reservations.id,
      reference: reservations.reference,
      status: reservations.status,
      checkIn: reservations.checkIn,
      checkOut: reservations.checkOut,
      totalMinor: reservations.totalMinor,
    })
    .from(reservations)
    .where(or(...resFilters)!)
    .orderBy(desc(reservations.createdAt))
    .limit(10);

  const relatedReservations: RelatedReservationItem[] = relatedResRows.map(
    (r) => ({
      id: r.id,
      reference: r.reference,
      status: r.status,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      totalMinor: r.totalMinor,
    }),
  );

  const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000);
  const isOverdue =
    enquiry.status === 'new' &&
    !enquiry.isSpam &&
    new Date(enquiry.createdAt) < twentyFourHoursAgo;

  return {
    id: enquiry.id,
    type: enquiry.type as EnquiryType,
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    subject: enquiry.subject,
    message: enquiry.message,
    checkIn: enquiry.checkIn,
    checkOut: enquiry.checkOut,
    nights,
    guests: enquiry.guests,
    roomTypeInterest: enquiry.roomTypeInterest,
    status: enquiry.status as EnquiryStatus,
    isSpam: enquiry.isSpam,
    isOverdue,
    readAt: enquiry.readAt ? enquiry.readAt.toISOString() : null,
    source: enquiry.source,
    ipAddress: enquiry.ipAddress,
    assignedTo: enquiry.assignedTo
      ? {
          id: enquiry.assignedTo,
          name:
            `${assigneeFirstName ?? ''} ${assigneeLastName ?? ''}`.trim() ||
            'Staff Member',
          role: assigneeRole ?? 'staff',
        }
      : null,
    reservationId: resId,
    convertedReservation,
    createdAt: enquiry.createdAt.toISOString(),
    updatedAt: enquiry.updatedAt.toISOString(),
    timeline,
    relatedEnquiries,
    relatedReservations,
  };
}

/**
 * Finds previous and next enquiry IDs within current filtered inbox sequence.
 */
export async function getEnquiryNeighbors(
  id: string,
  params: EnquiryListQueryParams,
  currentUserId: string,
): Promise<EnquiryNeighborsDTO> {
  const column =
    params.sort === 'status'
      ? enquiries.status
      : params.sort === 'checkIn'
        ? enquiries.checkIn
        : enquiries.createdAt;
  const direction = params.order === 'asc' ? asc : desc;
  const rows = await db
    .select({ id: enquiries.id })
    .from(enquiries)
    .where(enquiryWhere(params, currentUserId))
    .orderBy(direction(column), desc(enquiries.id));
  const ids = rows.map((row) => row.id);
  const index = ids.indexOf(id);

  if (index === -1) {
    return {
      previousId: null,
      nextId: null,
      currentPosition: 0,
      totalCount: ids.length,
    };
  }

  return {
    previousId: index > 0 ? ids[index - 1] : null,
    nextId: index < ids.length - 1 ? ids[index + 1] : null,
    currentPosition: index + 1,
    totalCount: ids.length,
  };
}

/**
 * Updates status, assignee, or spam flag with optimistic locking guard.
 */
export async function updateEnquiryStatusAndAssignee(
  id: string,
  input: EnquiryUpdateInput,
): Promise<
  | { success: true; enquiry: typeof enquiries.$inferSelect }
  | { success: false; stale: true }
> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(enquiries)
      .where(eq(enquiries.id, id))
      .limit(1)
      .for('update');
    if (!current) {
      throw new Error('Enquiry not found');
    }

    // Optimistic locking verification
    if (current.updatedAt.toISOString() !== input.version) {
      return { success: false, stale: true };
    }

    const updates: Partial<typeof enquiries.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.status !== undefined) {
      // Validate status rule: a converted enquiry cannot be reopened
      if (current.status === 'converted' && input.status !== 'converted') {
        throw new Error(
          'A converted enquiry cannot be reopened or changed to another status.',
        );
      }
      updates.status = input.status;
    }

    if (
      input.status === 'converted' &&
      !current.reservationId &&
      !current.convertedReservationId
    ) {
      throw new Error(
        'Create a reservation before marking an enquiry converted.',
      );
    }
    if (input.assignedTo) {
      const [staff] = await tx
        .select({ id: staffUsers.id })
        .from(staffUsers)
        .where(
          and(
            eq(staffUsers.id, input.assignedTo),
            eq(staffUsers.isActive, true),
          ),
        )
        .limit(1);
      if (!staff) throw new Error('Choose an active staff member.');
    }

    if (input.assignedTo !== undefined) {
      updates.assignedTo = input.assignedTo;
    }

    if (input.isSpam !== undefined) {
      updates.isSpam = input.isSpam;
    }

    const [updated] = await tx
      .update(enquiries)
      .set(updates)
      .where(eq(enquiries.id, id))
      .returning();

    if (!updated) return { success: false, stale: true };
    return { success: true, enquiry: updated };
  });
}

/**
 * Adds an internal staff note to the enquiry.
 */
export async function addEnquiryNoteRepo(
  enquiryId: string,
  body: string,
  staffUserId: string,
) {
  return db.transaction(async (tx) => {
    const [note] = await tx
      .insert(enquiryNotes)
      .values({
        enquiryId,
        staffUserId,
        createdBy: staffUserId,
        note: body,
        body,
      })
      .returning();

    // Bump enquiry updatedAt
    await tx
      .update(enquiries)
      .set({ updatedAt: new Date() })
      .where(eq(enquiries.id, enquiryId));

    return note;
  });
}

/**
 * Records an email or WhatsApp reply and automatically transitions 'new' status to 'replied'.
 */
export async function addEnquiryReplyRepo(
  data: {
    enquiryId: string;
    staffUserId: string;
    message: string;
    channel: 'email' | 'whatsapp';
    closeAfterSending?: boolean;
  },
  executor: Pick<typeof db, 'select' | 'insert' | 'update'> = db,
) {
  const [reply] = await executor
    .insert(enquiryReplies)
    .values({
      enquiryId: data.enquiryId,
      staffUserId: data.staffUserId,
      sentBy: data.staffUserId,
      message: data.message,
      channel: data.channel,
      sentVia: data.channel,
    })
    .returning();

  // Load current status
  const [enq] = await executor
    .select()
    .from(enquiries)
    .where(eq(enquiries.id, data.enquiryId))
    .limit(1);

  const updates: Partial<typeof enquiries.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (data.closeAfterSending && enq?.status !== 'converted') {
    updates.status = 'closed';
  } else if (enq && enq.status === 'new') {
    updates.status = 'replied';
  }

  await executor
    .update(enquiries)
    .set(updates)
    .where(eq(enquiries.id, data.enquiryId));

  return reply;
}

/** Atomically claims a reply retry key, records the reply, queues delivery, and audits it. */
export async function submitAdminEnquiryReply(params: {
  key: string;
  requestHash: string;
  enquiryId: string;
  staffUserId: string;
  actorRole: Parameters<
    typeof import('@/lib/db/repositories/audit.repo').recordAuditLog
  >[0]['actorRole'];
  channel: 'email' | 'whatsapp';
  subject?: string;
  body: string;
  closeAfterSending: boolean;
  templateKey?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  return db.transaction(async (tx) => {
    const claim = await claimIdempotency(
      params.key,
      24 * 3600,
      { requestHash: params.requestHash },
      tx,
    );
    if (!claim.claimed) {
      if (claim.record?.requestHash !== params.requestHash)
        return { kind: 'conflict' as const };
      if (claim.record.response)
        return { kind: 'replay' as const, response: claim.record.response };
      return { kind: 'processing' as const };
    }

    const [enquiry] = await tx
      .select()
      .from(enquiries)
      .where(eq(enquiries.id, params.enquiryId))
      .for('update');
    if (
      !enquiry ||
      enquiry.anonymisedAt ||
      (params.channel === 'email' ? !enquiry.email : !enquiry.phone)
    ) {
      await releaseIdempotency(params.key, tx);
      return { kind: enquiry ? ('invalid' as const) : ('missing' as const) };
    }

    const reply = await addEnquiryReplyRepo(
      {
        enquiryId: params.enquiryId,
        staffUserId: params.staffUserId,
        message: params.body,
        channel: params.channel,
        closeAfterSending: params.closeAfterSending,
      },
      tx,
    );
    if (params.channel === 'email') {
      await tx.insert(notificationLogs).values({
        id: reply.id,
        recipient: enquiry.email!,
        channel: 'email',
        subject: sanitizeEmailHeader(
          params.subject || `Re: ${enquiry.subject || 'Your enquiry'}`,
        ),
        body: params.body,
        templateKey: params.templateKey || 'enquiry_reply_custom',
        dedupeKey: `enquiry-reply:${reply.id}`,
        status: 'queued',
      });
    }
    await tx.insert(auditLogs).values({
      actorId: params.staffUserId,
      actorRole: params.actorRole,
      entity: 'enquiry',
      entityId: params.enquiryId,
      action: `enquiries.reply_${params.channel}`,
      changes: {
        channel: params.channel,
        closeAfterSending: params.closeAfterSending,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });
    const response = {
      success: true,
      channel: params.channel,
      replyId: reply.id,
      message:
        params.channel === 'email'
          ? 'Email reply queued for delivery.'
          : 'WhatsApp reply recorded successfully.',
    };
    await finishIdempotency(
      params.key,
      response,
      200,
      24 * 60,
      { requestHash: params.requestHash },
      tx,
    );
    return { kind: 'success' as const, response };
  });
}

/**
 * Bulk updates selected enquiries (assign, close, spam, not_spam).
 */
export async function bulkUpdateEnquiriesRepo(
  input: EnquiryBulkActionInput,
): Promise<{ modifiedCount: number }> {
  const { action, ids, assignedTo } = input;
  if (ids.length === 0) return { modifiedCount: 0 };

  const updates: Partial<typeof enquiries.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (action === 'assign') {
    updates.assignedTo = assignedTo ?? null;
  } else if (action === 'close') {
    // Only close non-converted enquiries
    const closed = await db
      .update(enquiries)
      .set({ status: 'closed', updatedAt: new Date() })
      .where(and(inArray(enquiries.id, ids), ne(enquiries.status, 'converted')))
      .returning({ id: enquiries.id });
    return { modifiedCount: closed.length };
  } else if (action === 'spam') {
    updates.isSpam = true;
  } else if (action === 'not_spam') {
    updates.isSpam = false;
  }

  const res = await db
    .update(enquiries)
    .set(updates)
    .where(inArray(enquiries.id, ids))
    .returning();

  return { modifiedCount: res.length };
}

/**
 * Anonymises guest personal data (owner only) for GDPR/NDPA erasure requests.
 */
export async function anonymiseEnquiryRepo(
  id: string,
  input: EnquiryAnonymiseInput,
): Promise<
  | { success: true; enquiry: typeof enquiries.$inferSelect }
  | { success: false; stale: true }
> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(enquiries)
      .where(eq(enquiries.id, id))
      .limit(1)
      .for('update');
    if (!current) throw new Error('Enquiry not found');

    if (current.updatedAt.toISOString() !== input.version) {
      return { success: false, stale: true };
    }

    const [anonymised] = await tx
      .update(enquiries)
      .set({
        name: 'Removed',
        email: 'Removed',
        phone: 'Removed',
        subject: 'Removed',
        message: 'Removed',
        ipAddress: null,
        userAgent: null,
        anonymisedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(enquiries.id, id))
      .returning();

    if (!anonymised) return { success: false, stale: true };
    return { success: true, enquiry: anonymised };
  });
}
