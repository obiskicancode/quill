/**
 * Server-side admin guards. Page guards redirect to the right screen; API
 * guards return typed envelopes. Both enforce MFA setup and role permissions
 * before a handler runs.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { can, ROLE_PERMISSIONS } from '@/lib/auth/permissions';
import {
  isMfaPending,
  resolveAdminSession,
  type AdminContext,
} from '@/lib/auth/session';
import { checkCsrf } from '@/lib/http/csrf';
import { apiFail } from '@/lib/http/envelope';
import type { Permission } from '@/types/auth.types';

/** Result of an API guard: the authenticated context or an error response. */
export type AdminGuardResult =
  { ok: true; context: AdminContext } | { ok: false; response: Response };

/** Resolves the current admin session from the request cookies. */
export async function readAdminContext(): Promise<AdminContext | null> {
  const cookieStore = await cookies();
  const request = new Request('http://admin.local/', {
    headers: { cookie: cookieStore.toString() },
  });
  return resolveAdminSession(request);
}

/**
 * Guards an admin page, redirecting unauthenticated users to login, owners who
 * still need MFA to account setup, and unauthorised roles to the forbidden
 * screen.
 */
export async function requireAdminPage(
  permission?: Permission,
  options: { allowPending?: boolean } = {},
): Promise<AdminContext> {
  const context = await readAdminContext();
  if (!context) redirect('/admin/login');
  if (isMfaPending(context) && !options.allowPending) {
    redirect('/admin/account?setup=required');
  }
  if (!can(context.role, permission)) redirect('/admin/forbidden');
  return context;
}

/** Whether the session's role grants a permission. */
export function canAccess(
  context: AdminContext,
  permission: Permission,
): boolean {
  return can(context.role, permission);
}

/** The full permission list for the session's role. */
export function permissionsFor(context: AdminContext): readonly Permission[] {
  return ROLE_PERMISSIONS[context.role];
}

/**
 * Guards an admin API route. Returns 401 for a missing session, 403 for
 * pending MFA setup or a missing permission, and the context on success.
 */
export async function guardAdminApi(
  request: Request,
  options: { permission?: Permission; allowPending?: boolean } = {},
): Promise<AdminGuardResult> {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const response = checkCsrf(request);
    if (response) return { ok: false, response };
  }
  const context = await resolveAdminSession(request);
  if (!context) {
    return {
      ok: false,
      response: apiFail(
        401,
        ERROR_MESSAGES.ADMIN_SESSION_EXPIRED,
        { code: ERROR_CODES.SESSION_EXPIRED },
        { noCache: true },
      ),
    };
  }

  if (isMfaPending(context) && !options.allowPending) {
    return {
      ok: false,
      response: apiFail(
        403,
        ERROR_MESSAGES.ADMIN_MFA_SETUP_REQUIRED,
        { code: ERROR_CODES.MFA_SETUP_REQUIRED, setupRequired: true },
        { noCache: true },
      ),
    };
  }

  if (options.permission && !can(context.role, options.permission)) {
    return {
      ok: false,
      response: apiFail(
        403,
        ERROR_MESSAGES.ADMIN_FORBIDDEN,
        { code: ERROR_CODES.NOT_ALLOWED },
        { noCache: true },
      ),
    };
  }

  return { ok: true, context };
}
