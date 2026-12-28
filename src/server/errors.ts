const statuses = {
  NOT_FOUND: 404,
  PRODUCT_NOT_FOUND: 404,
  INVALID_STATUS: 409,
  INSUFFICIENT_STOCK: 409,
  VALIDATION_ERROR: 422,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  constructor(readonly code: keyof typeof statuses, message: string, readonly details?: unknown) {
    super(message);
  }

  get status() {
    return statuses[this.code];
  }
}
