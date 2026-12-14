'use client';

import type { ComponentType } from 'react';

import { AdminError, AdminLoading } from '@/components/admin/AdminStates';
import { Button } from '@/components/ui/button';
import { useAdminSettings } from '@/hooks/services/admin/use-settings';
import type { AdminSettingsData } from '@/types/settings-admin.types';

export function SettingsLoadError({ retry }: { retry: () => void }) {
  return (
    <AdminError
      message="Could not load settings."
      action={
        <Button variant="secondary" size="sm" type="button" onClick={retry}>
          Try again
        </Button>
      }
    />
  );
}

export function SettingsEditorLoader({
  editor: Editor,
}: {
  editor: ComponentType<{ initialSettings: AdminSettingsData }>;
}) {
  const settings = useAdminSettings();
  if (settings.isPending) return <AdminLoading label="Loading settings…" />;
  if (settings.isError) {
    return <SettingsLoadError retry={() => void settings.refetch()} />;
  }
  return <Editor initialSettings={settings.data.data} />;
}
