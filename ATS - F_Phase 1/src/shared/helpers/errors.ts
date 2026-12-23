/** The message to show for an error caught from an API call or other failing code. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
