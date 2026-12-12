import { RequestValidationException } from '../exceptions/request-validation.exception.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
} from './list-query.js';

const config: ListQueryConfig = {
  searchFields: ['title', 'description'],
  filterFields: { price: 'number', status: 'string', createdAt: 'date' },
  selectableFields: ['title', 'price', 'createdAt'],
};

describe('parseListQuery', () => {
  it('defaults to page 1, limit 10, newest first', () => {
    const q = parseListQuery({}, config);
    expect(q).toMatchObject({
      page: 1,
      limit: 10,
      skip: 0,
      sort: { createdAt: -1 },
    });
    expect(q.filter).toEqual({});
    expect(q.projection).toBeUndefined();
  });

  it('ignores fields that are not allowlisted, including operator injection', () => {
    const q = parseListQuery(
      { password: 'x', 'role[$ne]': 'admin', $where: '1' },
      config,
    );
    expect(q.filter).toEqual({});
  });

  it('builds numeric ranges from flat bracket keys', () => {
    const q = parseListQuery(
      { 'price[gte]': '100', 'price[lte]': '1000' },
      config,
    );
    expect(q.filter).toEqual({ price: { $gte: 100, $lte: 1000 } });
  });

  it('rejects a non-numeric value for a numeric filter with a 400', () => {
    expect(() => parseListQuery({ price: 'abc' }, config)).toThrow(
      RequestValidationException,
    );
  });

  it('escapes the keyword so it cannot inject a regular expression', () => {
    const q = parseListQuery({ keyword: '(a+)+$' }, config);
    expect(q.filter.$or).toEqual([
      { title: { $regex: '\\(a\\+\\)\\+\\$', $options: 'i' } },
      { description: { $regex: '\\(a\\+\\)\\+\\$', $options: 'i' } },
    ]);
  });

  it('caps the page size', () => {
    expect(parseListQuery({ limit: '5000' }, config).limit).toBe(100);
  });

  it('keeps only allowlisted sort and select fields', () => {
    const q = parseListQuery(
      { sort: '-price,password', fields: 'title,password' },
      config,
    );
    expect(q.sort).toEqual({ price: -1 });
    expect(q.projection).toEqual({ title: 1 });
  });

  it('takes the last value of a repeated parameter (HTTP parameter pollution)', () => {
    expect(parseListQuery({ status: ['a', 'b'] }, config).filter).toEqual({
      status: 'b',
    });
  });

  it('lets the base filter win over query filters (ownership scoping)', () => {
    const q = parseListQuery({ status: 'x' }, config, { status: 'mine' });
    expect(q.filter).toEqual({ status: 'mine' });
  });

  it('maps from/to to a createdAt range', () => {
    const q = parseListQuery({ from: '2025-01-01', to: '2025-12-31' }, config);
    expect(q.filter.createdAt).toEqual({
      $gte: new Date('2025-01-01'),
      $lte: new Date('2025-12-31'),
    });
  });
});

describe('paginationResult', () => {
  it('reports next and prev pages from the filtered total', () => {
    expect(paginationResult(25, 2, 10)).toEqual({
      currentPage: 2,
      limit: 10,
      numberOfPages: 3,
      next: 3,
      prev: 1,
    });
    expect(paginationResult(0, 1, 10)).toEqual({
      currentPage: 1,
      limit: 10,
      numberOfPages: 0,
    });
  });
});
