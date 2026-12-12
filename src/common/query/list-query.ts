import { Types } from 'mongoose';
import { RequestValidationException } from '../exceptions/request-validation.exception.js';
import { isObjectId } from '../utils/object-id.js';

export type FieldKind = 'string' | 'number' | 'boolean' | 'objectId' | 'date';

export interface ListQueryConfig {
  /** Fields matched case-insensitively by `?keyword=`. */
  readonly searchFields: readonly string[];
  /** Fields accepted as `?field=value`; numbers and dates also as `?field[gte]=value`. */
  readonly filterFields: Readonly<Record<string, FieldKind>>;
  /** Fields accepted by `?sort=` and `?fields=`. */
  readonly selectableFields: readonly string[];
}

export interface ListQuery {
  filter: Record<string, unknown>;
  sort: Record<string, 1 | -1>;
  projection: Record<string, 1> | undefined;
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationResult {
  currentPage: number;
  limit: number;
  numberOfPages: number;
  next?: number;
  prev?: number;
}

export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;
const RANGE_OPERATORS = ['gte', 'gt', 'lte', 'lt'] as const;
type RangeOperator = (typeof RANGE_OPERATORS)[number];
const RESERVED = new Set([
  'page',
  'limit',
  'fields',
  'sort',
  'keyword',
  'from',
  'to',
]);

function single(value: unknown): unknown {
  return Array.isArray(value) ? value.at(-1) : value;
}

function invalid(path: string, value: unknown): RequestValidationException {
  return RequestValidationException.field(path, `Invalid value for ${path}`, {
    location: 'query',
    value,
  });
}

function positiveInt(raw: unknown, fallback: number, path: string): number {
  const value = single(raw);
  if (value === undefined || value === '') {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw invalid(path, value);
  }
  return number;
}

function cast(kind: FieldKind, path: string, raw: unknown): unknown {
  const value = single(raw);
  if (typeof value !== 'string') {
    throw invalid(path, value);
  }
  switch (kind) {
    case 'string':
      return value;
    case 'number': {
      const number = Number(value);
      if (value.trim() === '' || !Number.isFinite(number))
        throw invalid(path, value);
      return number;
    }
    case 'boolean':
      if (value !== 'true' && value !== 'false') throw invalid(path, value);
      return value === 'true';
    case 'objectId':
      if (!isObjectId(value)) throw invalid(path, value);
      return new Types.ObjectId(value);
    case 'date': {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw invalid(path, value);
      return date;
    }
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function addRange(
  filter: Record<string, unknown>,
  field: string,
  operator: RangeOperator,
  value: unknown,
): void {
  const current = filter[field];
  const range =
    typeof current === 'object' &&
    current !== null &&
    !(current instanceof Date)
      ? (current as Record<string, unknown>)
      : {};
  filter[field] = { ...range, [`$${operator}`]: value };
}

function fieldList(raw: unknown, allowed: readonly string[]): string[] {
  const value = single(raw);
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((field) => field.trim())
    .filter((field) => allowed.includes(field.replace(/^-/, '')));
}

/**
 * The legacy `ApiFeatures` (filter, sort, fields, keyword, paginate) with allowlisted
 * fields, so raw query keys never reach MongoDB and `keyword` cannot inject a regex.
 */
export function parseListQuery(
  query: Record<string, unknown>,
  config: ListQueryConfig,
  baseFilter: Record<string, unknown> = {},
): ListQuery {
  const filter: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(query)) {
    if (RESERVED.has(key)) continue;
    const bracket = /^(\w+)\[(gte|gt|lte|lt)\]$/.exec(key);
    if (bracket) {
      const [, field, operator] = bracket as unknown as [
        string,
        string,
        RangeOperator,
      ];
      const kind = config.filterFields[field];
      if (kind === 'number' || kind === 'date') {
        addRange(filter, field, operator, cast(kind, key, raw));
      }
      continue;
    }
    const kind = config.filterFields[key];
    if (!kind) continue;
    const nested = single(raw);
    if (
      typeof nested === 'object' &&
      nested !== null &&
      (kind === 'number' || kind === 'date')
    ) {
      for (const operator of RANGE_OPERATORS) {
        const operand = (nested as Record<string, unknown>)[operator];
        if (operand !== undefined) {
          addRange(
            filter,
            key,
            operator,
            cast(kind, `${key}[${operator}]`, operand),
          );
        }
      }
      continue;
    }
    filter[key] = cast(kind, key, raw);
  }

  if (query.from !== undefined)
    addRange(filter, 'createdAt', 'gte', cast('date', 'from', query.from));
  if (query.to !== undefined)
    addRange(filter, 'createdAt', 'lte', cast('date', 'to', query.to));

  const keyword = single(query.keyword);
  if (
    typeof keyword === 'string' &&
    keyword.trim() !== '' &&
    config.searchFields.length > 0
  ) {
    const pattern = { $regex: escapeRegex(keyword.trim()), $options: 'i' };
    filter.$or = config.searchFields.map((field) => ({ [field]: pattern }));
  }

  const sortFields = fieldList(query.sort, config.selectableFields);
  const sort: Record<string, 1 | -1> = {};
  for (const field of sortFields.length > 0 ? sortFields : ['-createdAt']) {
    sort[field.replace(/^-/, '')] = field.startsWith('-') ? -1 : 1;
  }

  const selected = fieldList(query.fields, config.selectableFields).map(
    (field) => field.replace(/^-/, ''),
  );
  const projection =
    selected.length > 0
      ? Object.fromEntries(selected.map((field) => [field, 1 as const]))
      : undefined;

  const page = positiveInt(query.page, 1, 'page');
  const limit = Math.min(
    positiveInt(query.limit, DEFAULT_LIMIT, 'limit'),
    MAX_LIMIT,
  );

  return {
    filter: { ...filter, ...baseFilter },
    sort,
    projection,
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function paginationResult(
  total: number,
  page: number,
  limit: number,
): PaginationResult {
  const result: PaginationResult = {
    currentPage: page,
    limit,
    numberOfPages: Math.ceil(total / limit),
  };
  if (page * limit < total) result.next = page + 1;
  if (page > 1) result.prev = page - 1;
  return result;
}

export interface ListResult<T> {
  results: number;
  paginationResult: PaginationResult;
  data: T[];
}
