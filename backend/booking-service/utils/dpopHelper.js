import { webcrypto } from "crypto";
globalThis.crypto = webcrypto; // ensure jose can run

import { generateKeyPair, exportJWK, SignJWT } from "jose";

let privateKey = null;
let publicJwk = null;

/**
 * Initialize one DPoP keypair for booking-service
 */
export async function initDPoPKeys() {
  if (privateKey) return publicJwk;
  const { publicKey, privateKey: priv } = await generateKeyPair("ES256");
  privateKey = priv;
  publicJwk = await exportJWK(publicKey);
  console.log("🔐 [DPoP] booking-service keypair initialized");
  return publicJwk;
}

/**
 * Generate a DPoP proof JWT
 */
export async function createDPoPProof(method, url) {
  if (!privateKey || !publicJwk) await initDPoPKeys();

  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();

  const jwt = await new SignJWT({
    htm: method.toUpperCase(),
    htu: url,
    iat: now,
    jti,
  })
    .setProtectedHeader({
      alg: "ES256",
      typ: "dpop+jwt",
      jwk: publicJwk,
    })
    .sign(privateKey);

  return jwt;
}
