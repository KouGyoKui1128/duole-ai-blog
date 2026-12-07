// STATIC_EXPORT=1 builds the public site as plain files for a CDN (npm run build:static).
// Without it the app runs as a server with the admin, as on Vercel.
export const STATIC_EXPORT = process.env.STATIC_EXPORT === "1"

// Images uploaded through the admin live in Vercel Blob, which is unreliable from
// mainland China. The static build points them at /media/<store>/<path> instead,
// and scripts/build-static.mjs copies each one into the export.
const BLOB_URL = /https:\/\/([a-z0-9]+)\.public\.blob\.vercel-storage\.com\//g

export function toStaticMediaUrls(text: string): string {
  return text.replace(BLOB_URL, "/media/$1/")
}
