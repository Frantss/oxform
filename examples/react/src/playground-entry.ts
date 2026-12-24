if (import.meta.env.DEV || import.meta.env.MODE === 'scan') {
  await import('./playground-scan');
}
await import('./playground');
