import { getAt, segments } from '#internal/paths';
import type { Path, PathValue } from './path-types';

export { isDeepEqual } from '#internal/paths';

/** Reads a path from plain values, for example from the state in a slot. */
export const get = <Values, const At extends Path<Values>>(values: Values, at: At): PathValue<Values, At> =>
  getAt(values, at) as PathValue<Values, At>;

/** An array holds its indices only, so `length` is not one of its keys. */
const holds = (container: object, key: string): boolean =>
  Array.isArray(container)
    ? /^(0|[1-9]\d*)$/u.test(key) && Number(key) < container.length
    : Object.hasOwn(container, key);

/**
 * True when each key of the path is an own key of the values, for example a path that a server sends.
 * A key that is missing in the values, such as an absent optional key, gives `false`.
 */
export const isPath = <Values>(values: Values, path: string): path is Path<Values> => {
  let current: unknown = values;
  for (const key of segments(path)) {
    if (typeof current !== 'object' || current === null || !holds(current, key)) return false;
    current = (current as Record<string, unknown>)[key];
  }
  return true;
};

/**
 * Makes a path safe for an element id. Letters and digits stay, a dot becomes `-`, and any other character
 * becomes `_<code point in hex>_`. Two different paths never give the same id part.
 */
export const idPart = (path: string): string =>
  path.replace(/[^A-Za-z0-9]/gu, character =>
    character === '.' ? '-' : `_${character.codePointAt(0)!.toString(16)}_`,
  );
