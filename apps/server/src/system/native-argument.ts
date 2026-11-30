/**
 * Prepares a value that Windows PowerShell 5.1 passes to a native program as `$env:NAME`.
 *
 * Reading the value from an environment variable keeps PowerShell from parsing it as script, but
 * PowerShell 5.1 then builds the native command line without escaping: it wraps a value that
 * contains whitespace in double quotes and copies everything else as it is. A `"` inside the value
 * therefore ends the argument, and the rest of the value becomes further arguments, options
 * included. This escapes the value by the rules the native program parses its command line with,
 * so it arrives as one argument, unchanged.
 *
 * Text written by someone else (a ticket or PR title, a model) must go through this, after a `--`.
 */
export function toPowerShellNativeArgument(value: string): string {
  // A quote is literal when an odd number of backslashes precedes it.
  const escaped = value.replace(/(\\*)"/g, '$1$1\\"');
  // Only a value with whitespace gets the wrapping quotes that trailing backslashes would escape.
  return /\s/.test(escaped) ? escaped.replace(/(\\+)$/, '$1$1') : escaped;
}
