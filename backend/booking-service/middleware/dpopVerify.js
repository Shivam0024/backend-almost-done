import { webcrypto } from "crypto";
globalThis.crypto = webcrypto; // ✅ ensures jose can use crypto.subtle


import { jwtVerify, importJWK, calculateJwkThumbprint } from "jose";
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";

export const verifyDPoP = ({ KEYCLOAK_URL, REALM }) => {
  const jwksUri = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/certs`;
  const client = jwksClient({ jwksUri, cache: true, timeout: 5000 });

  // 🔹 Helper: Fetch Keycloak's signing key
  const getKeycloakPublicKey = async (kid) => {
    return new Promise((resolve, reject) => {
      client.getSigningKey(kid, (err, key) => {
        if (err) return reject(err);
        resolve(key.getPublicKey());
      });
    });
  };

  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      const dpopHeader = req.headers.dpop;

      if (!authHeader || !dpopHeader) {
        return res
          .status(401)
          .json({ error: "Missing Authorization or DPoP header" });
      }

      const token = authHeader.split(" ")[1];
      const method = req.method;
      const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;

      // 1️⃣ Decode DPoP proof header (extract JWK)
      const [encodedHeader] = dpopHeader.split(".");
      const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString());
      const jwk = header.jwk;

      if (!jwk) throw new Error("DPoP proof missing JWK in header");

      // 2️⃣ Import public key from JWK
      const publicKey = await importJWK(jwk, "ES256");

      // 3️⃣ Verify DPoP proof JWT
      const { payload: dpopPayload, protectedHeader } = await jwtVerify(dpopHeader, publicKey, {
        algorithms: ["ES256"],
      });

      // 4️⃣ Validate method and URL binding
      if (dpopPayload.htm !== method)
        throw new Error(`DPoP method mismatch: expected ${method}, got ${dpopPayload.htm}`);
      if (dpopPayload.htu !== url)
        throw new Error(`DPoP URL mismatch: expected ${url}, got ${dpopPayload.htu}`);

      // 5️⃣ Compute thumbprint of JWK
      const jwkThumbprint = await calculateJwkThumbprint(jwk);

      // 6️⃣ Verify Access Token with Keycloak’s public key
      const decodedHeader = jwt.decode(token, { complete: true }).header;
      const key = await getKeycloakPublicKey(decodedHeader.kid);
      const verifiedToken = jwt.verify(token, key, { algorithms: ["RS256"] });

      // 7️⃣ Check cnf.jkt (binding claim)
      if (!verifiedToken.cnf || verifiedToken.cnf.jkt !== jwkThumbprint) {
        throw new Error("DPoP key does not match access token binding (cnf.jkt)");
      }

      // ✅ Verified
      console.log("✅ [DPoP] Proof verified successfully!");
      console.log("👤 User:", verifiedToken.preferred_username);
      console.log("🔹 Thumbprint:", jwkThumbprint);
      console.log("🔹 cnf.jkt:", verifiedToken.cnf.jkt);

      req.user = {
        id: verifiedToken.sub,
        username: verifiedToken.preferred_username,
      };

      next();
    } catch (err) {
      console.error("❌ [DPoP] Verification failed:", err.message);
      return res.status(401).json({ error: "Invalid DPoP proof", details: err.message });
    }
  };
};
