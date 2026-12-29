export function numberOrNull(form: FormData, name: string) {
  const value = form.get(name);
  return value ? Number(value) : null;
}
