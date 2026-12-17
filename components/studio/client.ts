export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(path: string, value?: unknown): Promise<T> {
  const response = await fetch("/api/studio/" + path, {
    cache: "no-store",
    ...(value instanceof File
      ? { method: "POST", body: value }
      : value === undefined
        ? {}
        : { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) }),
  });
  const data = await response.json();
  if (!response.ok) throw new ApiError(response.status, data.error || "Could not load Studio.");
  return data.data;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
