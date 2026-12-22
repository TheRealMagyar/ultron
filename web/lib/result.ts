// The common reply of the server actions, with the text already translated.
export type Result<Data = unknown> = { ok?: string; error?: string; data?: Data };
export type FormAction<Data = unknown> = (previous: Result<Data>, form: FormData) => Promise<Result<Data>>;

export const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};
