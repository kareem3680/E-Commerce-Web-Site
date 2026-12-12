import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/** The value must equal another property of the same object (password confirmations). */
export function Match<T extends object>(
  property: keyof T & string,
  options?: ValidationOptions,
) {
  return (object: T, propertyName: string): void => {
    registerDecorator({
      name: 'match',
      target: object.constructor,
      propertyName,
      constraints: [property],
      options,
      validator: {
        validate(value: unknown, args?: ValidationArguments): boolean {
          return (
            args !== undefined &&
            value === (args.object as Record<string, unknown>)[property]
          );
        },
      },
    });
  };
}
