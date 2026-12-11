import { stripInvisible } from './vendor/strip-invisible';

/** Two keys of one object became identical once invisible characters were stripped. */
export class StateKeyCollisionError extends Error {
  constructor() {
    super('Two keys in state became identical after invisible characters were stripped; nothing was sent');
    this.name = 'StateKeyCollisionError';
  }
}

function walk(value: unknown): unknown {
  if (typeof value === 'string') return stripInvisible(value);
  if (Array.isArray(value)) return value.map(walk);
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).map(([k, v]): [string, unknown] => [stripInvisible(k), walk(v)]);
    if (new Set(entries.map(([k]) => k)).size !== entries.length) throw new StateKeyCollisionError();
    // fromEntries defines own properties, so a "__proto__" key stays ordinary data.
    return Object.fromEntries(entries);
  }
  return value;
}

/**
 * `state` as it would be sent (its JSON form), with invisible characters removed
 * from every string, object keys included. Never mutates the input.
 *
 * @throws StateKeyCollisionError if stripping makes two keys of one object equal
 */
export function stripState<T>(state: T): T {
  // JSON.stringify(undefined) is undefined; leave that case as it was.
  const json = JSON.stringify(state);
  if (json === undefined) return state;
  return walk(JSON.parse(json)) as T;
}
