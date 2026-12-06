/**
 * True in the static build (`npm run build:static`). There is no server then:
 * the browser answers /api/* itself from an in-memory copy of the database
 * snapshot, and every change is lost on reload.
 */
export const STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === '1'
