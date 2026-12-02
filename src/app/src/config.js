// Web App URL from Apps Script: Deploy > Manage deployments > Web app URL.
// See docs/deploy.md. Every phone talks to this one URL.
// For local testing set EXPO_PUBLIC_API_URL=http://localhost:8787 (npm run dev:api).
export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://script.google.com/macros/s/ISI_ID_DEPLOYMENT/exec';
