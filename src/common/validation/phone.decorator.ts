import {
  isMobilePhone,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';

/** Legacy accepted Egyptian and Saudi mobile numbers. */
export const PHONE_LOCALES = ['ar-EG', 'ar-SA'] as const;

export const IsLegacyPhone = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isLegacyPhone',
      validator: {
        validate: (value: unknown): boolean =>
          typeof value === 'string' &&
          PHONE_LOCALES.some((locale) => isMobilePhone(value, locale)),
      },
    },
    options,
  );
