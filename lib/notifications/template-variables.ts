function templateTags(value: string): string[] {
  return value.match(/\{\{\{[\s\S]*?\}\}\}|\{\{[\s\S]*?\}\}|\{\{/g) ?? [];
}

export function sameTemplateTags(before: string, after: string) {
  const original = templateTags(before);
  const updated = templateTags(after);
  return (
    original.length === updated.length &&
    original.every((tag, index) => tag === updated[index])
  );
}
