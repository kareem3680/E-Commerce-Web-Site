/** Equivalent of the legacy `slugify(value)` followed by the schemas' `lowercase: true`. */
export function toSlug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/[^\w\s$*_+~.()'"!:@-]/g, '')
    .replace(/\s+/g, '-')
    .toLowerCase();
}
