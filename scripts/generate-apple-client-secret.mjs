// Generates the Sign in with Apple client secret (an ES256 JWT) that Auth.js needs as AUTH_APPLE_SECRET.
// Apple caps its lifetime at 6 months, so rerun this and redeploy before it expires.
//   APPLE_TEAM_ID=... APPLE_KEY_ID=... APPLE_PRIVATE_KEY="$(cat AuthKey_XXXX.p8)" AUTH_APPLE_ID=<Services ID> \
//     npm run apple:secret
import { SignJWT, importPKCS8 } from 'jose';

const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, AUTH_APPLE_ID } = process.env;
if (!APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY || !AUTH_APPLE_ID) {
  console.error('Set APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY and AUTH_APPLE_ID (the Services ID).');
  process.exit(1);
}

const key = await importPKCS8(APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'), 'ES256');
const SIX_MONTHS = 60 * 60 * 24 * 180;
const secret = await new SignJWT({})
  .setProtectedHeader({ alg: 'ES256', kid: APPLE_KEY_ID })
  .setIssuer(APPLE_TEAM_ID)
  .setSubject(AUTH_APPLE_ID)
  .setAudience('https://appleid.apple.com')
  .setIssuedAt()
  .setExpirationTime(Math.floor(Date.now() / 1000) + SIX_MONTHS)
  .sign(key);

console.log(secret);
