export function logAppError(context: string, error: unknown) {
  if (error instanceof Error) {
    console.error(`[${context}] ${error.message}`, error);
    return;
  }

  console.error(`[${context}]`, error);
}
