'use client';

import NextImage from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Edit, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { adminService } from '@/app/api/services/admin.service';
import { ContentNav } from '@/components/admin/content/ContentNav';
import { TeamDialog } from '@/components/admin/content/TeamDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { toast } from '@/components/ui/toast';
import { useTeamMembers } from '@/hooks/services/admin/use-content';
import { queryKeys } from '@/hooks/services/query-keys';
import type { TeamMemberAdminItem } from '@/types/content-admin.types';

export default function TeamAdminPage() {
  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] =
    useState<TeamMemberAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const queryClient = useQueryClient();
  const {
    data: team = [],
    isPending: isLoading,
    error,
    refetch: loadTeam,
  } = useTeamMembers();

  async function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= team.length) return;

    const reordered = [...team];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    queryClient.setQueryData(queryKeys.admin.content.team(), reordered);
    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await adminService.reorderTeamMembers(reordered.map((item) => item.id));
    } catch {
      toast.add({
        title: 'Reorder error',
        description: 'Failed to persist order.',
        type: 'error',
      });
      loadTeam();
    }
  }

  async function handleDelete(m: TeamMemberAdminItem) {
    if (
      !(await confirm({
        title: 'Delete team member?',
        description: `Are you sure you want to remove ${m.name} from the team directory?`,
        confirmLabel: 'Delete member',
        tone: 'danger',
      }))
    )
      return;
    try {
      await adminService.deleteTeamMember(m.id);

      toast.add({
        title: 'Deleted',
        description: 'Team member removed.',
        type: 'success',
      });
      loadTeam();
    } catch (err) {
      toast.add({
        title: 'Delete error',
        description:
          err instanceof Error ? err.message : 'Error deleting member.',
        type: 'error',
      });
    }
  }

  const publishedCount = team.filter((m) => m.isActive).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Members"
        description="Hotel leadership and hospitality staff featured on the public About page."
      />

      <ContentNav />
      {error && (
        <p role="alert" className="text-destructive">
          {error.message}
        </p>
      )}

      <div className="sr-only" aria-live="polite">
        {reorderAnnouncement}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Team Profiles ({team.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            {publishedCount} published on the About page. Note: If no members
            are published, the About page automatically omits the section.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSelectedMember(null);
            setIsDialogOpen(true);
          }}
          className="min-h-9 gap-1.5 bg-brand px-3.5 text-xs font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Member
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Member & Role</th>
                <th className="px-4 py-3">Bio</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading team members...
                  </td>
                </tr>
              ) : team.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No team members added yet. Click &quot;Add Member&quot; to
                    introduce your team.
                  </td>
                </tr>
              ) : (
                team.map((m, idx) => (
                  <tr
                    key={m.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    {/* Order */}
                    <td className="w-16 px-4 py-3 text-center">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${m.name} up`}
                          className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <span className="w-4 font-semibold text-ink">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'down')}
                          disabled={idx === team.length - 1}
                          aria-label={`Move ${m.name} down`}
                          className="rounded p-1 text-muted-foreground hover:bg-card hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Member Info */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {m.imageUrl ? (
                          <NextImage
                            unoptimized
                            width={640}
                            height={480}
                            src={m.imageUrl}
                            alt={m.imageAlt || m.name}
                            className="size-11 shrink-0 rounded-full border border-line object-cover"
                          />
                        ) : (
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand">
                            {m.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="text-sm font-semibold text-ink">
                            {m.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {m.role || 'Hospitality Staff'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Bio */}
                    <td className="line-clamp-2 max-w-sm px-4 py-3 text-muted-foreground">
                      {m.bio || '—'}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          m.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {m.isActive ? 'Published' : 'Draft'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedMember(m);
                            setIsDialogOpen(true);
                          }}
                          className="h-8 gap-1 px-2.5 text-xs font-semibold"
                        >
                          <Edit className="size-3.5" />
                          Edit
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDelete(m)}
                          className="h-8 gap-1 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <TeamDialog
        member={selectedMember}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedMember(null);
        }}
        onSave={loadTeam}
      />
    </div>
  );
}
