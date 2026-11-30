import { describe, expect, it } from 'vitest';
import { toPowerShellNativeArgument } from './native-argument.js';

/**
 * Each expectation was checked against Windows PowerShell 5.1 itself (27/11/2026): with the escaped
 * value in an environment variable, `native -- $env:VALUE` hands the native program the original
 * value as exactly one argument.
 */
describe('toPowerShellNativeArgument', () => {
  it('leaves a value without quotes or trailing backslashes alone', () => {
    expect(toPowerShellNativeArgument('Review PR #5: sửa lỗi')).toBe('Review PR #5: sửa lỗi');
    expect(toPowerShellNativeArgument("single 'quotes' $dollar `tick` %PATH% ; & | > <")).toBe(
      "single 'quotes' $dollar `tick` %PATH% ; & | > <",
    );
  });

  it('escapes a double quote, so a title cannot end the argument and add options', () => {
    expect(toPowerShellNativeArgument('Fix typo" --dangerously-skip-permissions "x')).toBe(
      'Fix typo\\" --dangerously-skip-permissions \\"x',
    );
    expect(toPowerShellNativeArgument('no-space"quote')).toBe('no-space\\"quote');
  });

  it('doubles the backslashes in front of a double quote', () => {
    expect(toPowerShellNativeArgument('back\\\\"slashes')).toBe('back\\\\\\\\\\"slashes');
    expect(toPowerShellNativeArgument('C:\\dir\\ "quoted\\" end')).toBe('C:\\dir\\ \\"quoted\\\\\\" end');
  });

  it('doubles trailing backslashes only when PowerShell will wrap the value in quotes', () => {
    expect(toPowerShellNativeArgument('ends with backslash\\')).toBe('ends with backslash\\\\');
    expect(toPowerShellNativeArgument('line one\nline two\\')).toBe('line one\nline two\\\\');
    expect(toPowerShellNativeArgument('endsnospace\\')).toBe('endsnospace\\');
  });
});
