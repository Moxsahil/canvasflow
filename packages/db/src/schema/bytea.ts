import { customType } from 'drizzle-orm/pg-core';

/** A Postgres bytea column, read and written as a Uint8Array. */
export const bytea = customType<{ data: Uint8Array; default: false }>({
  dataType() {
    return 'bytea';
  },
  toDriver(value: Uint8Array): Buffer {
    return Buffer.from(value);
  },
  fromDriver(value: unknown): Uint8Array {
    if (value instanceof Uint8Array) return value;
    if (Buffer.isBuffer(value)) return new Uint8Array(value);
    throw new Error('Unexpected bytea value type');
  },
});
