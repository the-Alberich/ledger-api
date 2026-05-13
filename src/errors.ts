/**
 * Base class for all application errors. Carries an HTTP status code so that
 * the centralized error handler in app.ts can map domain failures to responses
 * without that logic leaking into individual route handlers.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string) { super(400, message); }
}

export class NotFoundError extends AppError {
  constructor(message: string) { super(404, message); }
}

export class ConflictError extends AppError {
  constructor(message: string) { super(409, message); }
}

export class UnprocessableError extends AppError {
  constructor(message: string) { super(422, message); }
}
