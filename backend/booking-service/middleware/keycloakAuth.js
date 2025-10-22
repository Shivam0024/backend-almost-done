// /booking-service/middleware/keycloakAuth.js
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";

export const keycloakAuth = ({ KEYCLOAK_URL, REALM }) => {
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
          console.error("❌ Error fetching signing key:", err.message);
          return callback(err);
        }
        const signingKey = key.getPublicKey();
        callback(null, signingKey);
      });
    };

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      console.warn("⚠️ No Authorization header on:", req.originalUrl);
      return res.status(401).json({ error: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    console.log("\n=============================");
    console.log("🧩 Incoming request:", req.method, req.originalUrl);
    console.log("🔑 JWKS URI:", jwksUri);
    console.log("🔍 Token (first 30 chars):", token.substring(0, 30) + "...");

    jwt.verify(token, getKey, { algorithms: ["RS256"], clockTolerance: 10 }, (err, decoded) => {
      if (err) {
        console.error("❌ Token verification failed:", err.message);
        return res.status(401).json({
          error: "Invalid token",
          details: err.message,
        });
      }

      console.log("✅ Token verified successfully!");
      console.log("👤 User:", decoded.preferred_username);
      console.log("🔹 Issuer:", decoded.iss);
      console.log("🔹 Audience:", decoded.aud);
      console.log("=============================\n");

      req.user = { id: decoded.sub, username: decoded.preferred_username };
      next();
    });
  };
};
