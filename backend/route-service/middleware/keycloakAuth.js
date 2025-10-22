

// route-service/middleware/keycloakAuth.js
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";

export const keycloakAuth = ({ KEYCLOAK_URL, REALM, EXPECTED_AUDIENCE, TRUSTED_CLIENT }) => {
  return (req, res, next) => {
    if (!KEYCLOAK_URL || !REALM) {
      console.error("❌ Missing KEYCLOAK_URL or REALM in middleware args!");
      return res.status(500).json({ error: "Server misconfiguration" });
    }

    const jwksUri = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect/certs`;
    const client = jwksClient({
      jwksUri,
      cache: true,
      timeout: 5000,
    });

    const getKey = (header, callback) => {
      client.getSigningKey(header.kid, (err, key) => {
        if (err) {
          console.error("❌ Failed to get signing key:", err.message);
          return callback(err);
        }
        callback(null, key.getPublicKey());
      });
    };

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      console.warn("⚠️ No Authorization header on:", req.originalUrl);
      return res.status(401).json({ error: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    jwt.verify(token, getKey, { algorithms: ["RS256"] }, (err, decoded) => {
      if (err) {
        console.error("❌ Token verification failed:", err.message);
        return res.status(401).json({ error: "Invalid token", details: err.message });
      }

      console.log("\n=============================");
      console.log("✅ [Route-Service] Token verified");
      console.log("🔹 Issuer:", decoded.iss);
      console.log("🔹 Audience:", decoded.aud);
      console.log("🔹 Authorized party (azp):", decoded.azp || "(none)");
      console.log("🔹 Client ID:", decoded.client_id || "(none)");
      console.log("=============================\n");

      // ✅ Step 1: Ensure token is meant for this service
      if (!decoded.aud || !decoded.aud.includes(EXPECTED_AUDIENCE)) {
        console.error(`🚫 Invalid audience. Expected: ${EXPECTED_AUDIENCE}`);
        return res.status(403).json({ error: "Token not valid for this service" });
      }

      // ✅ Step 2: Ensure token came from booking-service (trusted)
      const tokenClient = decoded.azp || decoded.client_id;
      if (TRUSTED_CLIENT && tokenClient !== TRUSTED_CLIENT) {
        console.error(`🚫 Unauthorized client: ${tokenClient}`);
        return res.status(403).json({ error: "Unauthorized token source" });
      }

      // ✅ Step 3: Attach info for downstream logging
      req.user = {
        username: decoded.preferred_username || tokenClient,
        client: tokenClient,
      };

      next();
    });
  };
};
