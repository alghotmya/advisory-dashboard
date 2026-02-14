// API base URL for Advisory Command Tower backend (API Gateway + Lambda).
// Set VITE_API_URL in .env or when building for production.
export const API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL) ||
  'https://pj9c8omo00.execute-api.ca-central-1.amazonaws.com/prod'
