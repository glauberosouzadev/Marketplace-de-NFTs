import type { Quote } from './entities'

export type ErrorCode =
  | 'VALIDATION'
  | 'SESSION_EXPIRED'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'AVAILABILITY_CONFLICT'
  | 'EMAIL_TAKEN'
  | 'USERNAME_TAKEN'
  | 'QUOTE_STALE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'WALLET_DISCONNECTED'
  | 'COUPON_INVALID'
  | 'COUPON_EXPIRED'
  | 'TRANSIENT'

export type FieldErrors = Record<string, string>

export interface ErrorEnvelope {
  code: ErrorCode
  message: string
  fieldErrors?: FieldErrors
}

/** Corpo do 409 `QUOTE_STALE` em `POST /orders`: traz a cotação recalculada. */
export interface QuoteStaleBody extends ErrorEnvelope {
  code: 'QUOTE_STALE'
  quote: Quote
}

export interface ApiError {
  kind: 'http' | 'network' | 'timeout' | 'canceled'
  status?: number
  code: ErrorCode
  message: string
  fieldErrors?: FieldErrors
}
