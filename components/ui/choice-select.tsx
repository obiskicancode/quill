'use client';

import type { ComponentProps, ReactNode, Ref } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ChoiceSelectProps extends Omit<
  ComponentProps<typeof SelectTrigger>,
  'value' | 'onChange' | 'children'
> {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly { value: string; label: ReactNode }[];
  name?: string;
  ref?: Ref<HTMLButtonElement>;
}

export function ChoiceSelect({
  value,
  onValueChange,
  options,
  name,
  ...triggerProps
}: ChoiceSelectProps) {
  return (
    <Select
      name={name}
      value={value}
      items={options}
      disabled={triggerProps.disabled}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
    >
      <SelectTrigger {...triggerProps}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
