'use client';

import NextImage from 'next/image';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ContentNav } from '@/components/admin/content/ContentNav';
import { TeamDialog } from '@/components/admin/content/TeamDialog';
import { PageHeader } from '@/components/admin/PageHeader';
import { ReorderButtons } from '@/components/admin/ReorderButtons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import {
  useDeleteTeamMember,
  useReorderTeamMembers,
  useTeamMembers,
} from '@/hooks/services/admin/use-content';
import type { TeamMemberAdminItem } from '@/types/content-admin.types';

export default function TeamAdminPage() {
  const reorderTeamMembersMutation = useReorderTeamMembers();
  const deleteTeamMemberMutation = useDeleteTeamMember();

  const confirm = useConfirm();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] =
    useState<TeamMemberAdminItem | null>(null);
  const [reorderAnnouncement, setReorderAnnouncement] = useState('');

  const {
    data: team = [],
    isPending: isLoading,
    error,
    refetch: loadTeam,
  } = useTeamMembers();

  async function handleMove(index: number, direction: 'up' | 'down') {
    if (reorderTeamMembersMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= team.length) return;

    const reordered = [...team];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setReorderAnnouncement(
      `${moved.name} moved ${direction} to position ${targetIndex + 1}.`,
    );

    try {
      await reorderTeamMembersMutation.mutateAsync([
        reordered.map((item) => item.id),
      ]);
    } catch {
      toast.add({
        title: ERROR_MESSAGES.REORDER_ERROR,
        description: ERROR_MESSAGES.FAILED_TO_PERSIST_ORDER,
        type: 'error',
      });
      loadTeam();
    }
  }

  async function handleDelete(m: TeamMemberAdminItem) {
    if (deleteTeamMemberMutation.isPending) return;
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
      await deleteTeamMemberMutation.mutateAsync([m.id]);

      toast.add({
        title: 'Deleted',
        description: 'Team member removed.',
        type: 'success',
      });
    } catch (err) {
      toast.add({
        title: ERROR_MESSAGES.DELETE_ERROR,
        description:
          err instanceof Error
            ? err.message
            : ERROR_MESSAGES.ERROR_DELETING_MEMBER,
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
          <h2 className="text-small font-semibold text-ink">
            Team Profiles ({team.length})
          </h2>
          <p className="text-caption text-muted-foreground">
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
          className="min-h-9 gap-1.5 bg-primary px-3.5 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
        >
          <Plus className="size-4" />
          Add Member
        </Button>
      </div>

      <Card className="overflow-hidden rounded-card border-line bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-caption">
            <TableHeader className="border-b border-line bg-muted font-semibold text-muted-foreground">
              <TableRow>
                <TableHead className="px-4 py-3">Order</TableHead>
                <TableHead className="px-4 py-3">Member & Role</TableHead>
                <TableHead className="px-4 py-3">Bio</TableHead>
                <TableHead className="px-4 py-3">Status</TableHead>
                <TableHead className="px-4 py-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-line">
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    Loading team members...
                  </TableCell>
                </TableRow>
              ) : team.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-12 text-center text-muted-foreground"
                  >
                    No team members added yet. Click &quot;Add Member&quot; to
                    introduce your team.
                  </TableCell>
                </TableRow>
              ) : (
                team.map((m, idx) => (
                  <TableRow
                    key={m.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    <TableCell className="w-16 px-4 py-3 text-center">
                      <ReorderButtons
                        label={`${m.name}`}
                        index={idx}
                        count={team.length}
                        showPosition={true}
                        onMove={(direction) => handleMove(idx, direction)}
                      />
                    </TableCell>

                    <TableCell className="px-4 py-3">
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
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-small font-bold text-brand-ink">
                            {m.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="text-small font-semibold text-ink">
                            {m.name}
                          </div>
                          <div className="text-caption text-muted-foreground">
                            {m.role || 'Hospitality Staff'}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="line-clamp-2 max-w-sm px-4 py-3 text-muted-foreground">
                      {m.bio || '—'}
                    </TableCell>

                    <TableCell className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
                          m.isActive
                            ? 'bg-success/10 text-success'
                            : 'bg-muted/10 text-muted-foreground'
                        }`}
                      >
                        {m.isActive ? 'Published' : 'Draft'}
                      </span>
                    </TableCell>

                    <TableCell className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedMember(m);
                            setIsDialogOpen(true);
                          }}
                          className="h-8 gap-1 px-2.5 text-caption font-semibold"
                        >
                          <Edit className="size-3.5" />
                          Edit
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDelete(m)}
                          className="h-8 gap-1 px-2.5 text-caption text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <TeamDialog
        member={selectedMember}
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedMember(null);
        }}
      />
    </div>
  );
}
