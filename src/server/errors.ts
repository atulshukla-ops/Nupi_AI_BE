/** An error that becomes an HTTP response: `{ message, code }` with this status. Imports nothing, so any module can use it. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string, public headers?: Record<string, string>) { super(message); }
}
