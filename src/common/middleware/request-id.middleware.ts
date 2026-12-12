import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const VALID_ID = /^[\w.-]{1,128}$/;

/** Runs before guards, so refused requests (401, 403, 429) carry an id too. */
export function requestId(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && VALID_ID.test(incoming)
      ? incoming
      : randomUUID();
  req.headers['x-request-id'] = id;
  res.setHeader('X-Request-Id', id);
  next();
}
