"use client";
/** Tiny JSON fetch wrapper. Throws Error(message) with .status and .code on failure. */
export class ApiError extends Error { constructor(public status: number, message: string, public code?: string) { super(message); } }

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    credentials: "same-origin",
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T & { message?: string; code?: string }) : ({} as T & { message?: string; code?: string });
  if (!res.ok) throw new ApiError(res.status, data.message ?? `Request failed (${res.status})`, data.code);
  return data;
}
