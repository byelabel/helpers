import { describe, expect, it } from 'vitest';
import {
  isArray,
  isBoolean,
  isEmail,
  isPhoneNumber,
  isInteger,
  isNonEmptyArray,
  isNonEmptyString,
  isNonNullObject,
  isNumber,
  isNumeric,
  isString,
  isUUID
} from './validator';

describe('validator', () => {
  it('isArray', () => {
    expect(isArray([])).toBe(true);
    expect(isArray([1])).toBe(true);
    expect(isArray('a')).toBe(false);
    expect(isArray(null)).toBe(false);
  });

  it('isNonEmptyArray', () => {
    expect(isNonEmptyArray([])).toBe(false);
    expect(isNonEmptyArray([1])).toBe(true);
  });

  it('isBoolean', () => {
    expect(isBoolean(true)).toBe(true);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean('true')).toBe(false);
  });

  it('isNumber', () => {
    expect(isNumber(0)).toBe(true);
    expect(isNumber(1.5)).toBe(true);
    expect(isNumber('1')).toBe(false);
  });

  it('isInteger', () => {
    expect(isInteger(1)).toBe(true);
    expect(isInteger('1')).toBe(true);
    expect(isInteger(1.5)).toBe(false);
  });

  it('isNumeric', () => {
    expect(isNumeric(0)).toBe(true);
    expect(isNumeric('42')).toBe(true);
    expect(isNumeric('abc')).toBe(false);
    expect(isNumeric('')).toBe(false);
  });

  it('isString / isNonEmptyString', () => {
    expect(isString('')).toBe(true);
    expect(isNonEmptyString('')).toBe(false);
    expect(isNonEmptyString('hi')).toBe(true);
  });

  it('isNonNullObject', () => {
    expect(isNonNullObject({})).toBe(false);
    expect(isNonNullObject({ a: 1 })).toBe(true);
    expect(isNonNullObject(null)).toBe(false);
  });

  it('isEmail', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('not-email')).toBe(false);
  });

  it('isUUID', () => {
    expect(isUUID('00000000-0000-4000-8000-000000000000')).toBe(true);
    expect(isUUID('abc')).toBe(false);
  });
});

describe('isNumeric NaN handling', () => {
  it('rejects NaN', () => {
    expect(isNumeric(NaN)).toBe(false);
  });

  it('rejects the string "NaN"', () => {
    expect(isNumeric('NaN')).toBe(false);
  });

  it('still accepts numbers and numeric strings', () => {
    expect(isNumeric(0)).toBe(true);
    expect(isNumeric(-1.5)).toBe(true);
    expect(isNumeric('3.14')).toBe(true);
  });
});

describe('isPhoneNumber', () => {
  it.each([
    '+491751212448',
    '+49 1751 212448',
    '+49 175 12 12 448',
    '+49 (0)175 1212448',
    '0049 175 1212448',
    '0175 1212448',
    '+49 30 123456',
    '+44 20 7946 0958',
    '+33 6 12 34 56 78',
    '+90 532 123 45 67',
    '+1 (555) 123-4567',
    '555.123.4567',
    '555-123-4567 ext. 89',
    '+1 555 123 4567 x12',
    ' +491751212448 ',
  ])('accepts %s', (value) => {
    expect(isPhoneNumber(value)).toBe(true);
  });

  it.each([
    '',
    '   ',
    '123456',
    '+1234567890123456',
    'abc1234567',
    '+49 175 abc 1212',
    '++491751212448',
    '+49 (175 1212448',
    '-491751212448',
    null,
    undefined,
    4915112345678,
  ])('rejects %s', (value) => {
    expect(isPhoneNumber(value)).toBe(false);
  });
});
