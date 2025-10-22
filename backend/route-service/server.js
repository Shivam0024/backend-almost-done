

import express from "express";
import https from "https";
import fs from "fs";
import dotenv from "dotenv";
import cors from "cors";
import { keycloakAuth } from "./middleware/keycloakAuth.js";

dotenv.config();
// process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // Allow self-signed certs

const app = express();
app.use(express.json());
app.use(cors({ origin: (o, cb) => cb(null, true), credentials: true }));

// ✅ Route data
const routes = [
  { from: "Guindy", to: "Teynampet", fare: 24 },
  { from: "Airport", to: "Guindy", fare: 50 },
  { from: "Chennai Central", to: "High Court", fare: 30 },
];

// ✅ Secure endpoint — verifies exchanged token
app.get(
  "/api/routes",
  keycloakAuth({
    KEYCLOAK_URL: process.env.KEYCLOAK_URL,
    REALM: process.env.REALM,
    EXPECTED_AUDIENCE: process.env.ROUTE_SERVICE_CLIENT_ID || "route-service",
    TRUSTED_CLIENT: process.env.TRUSTED_CLIENT_ID || "booking-service", // only booking-service allowed
  }),
  (req, res) => {
    const { from, to } = req.query;

    console.log(`📥 [Route-Service] Request from client: ${req.user.client}`);
    console.log(`🔍 Query params: from=${from}, to=${to}`);

    if (from && to) {
      const match = routes.find(
        (r) =>
          r.from.toLowerCase() === from.toLowerCase() &&
          r.to.toLowerCase() === to.toLowerCase()
      );
      if (match) {
        console.log(`✅ Route found: ${match.from} → ${match.to}, Fare: ₹${match.fare}`);
        return res.json([match]);
      }
      console.warn(`⚠️ Route not found: ${from} → ${to}`);
      return res.status(404).json({ error: "Route not found" });
    }

    console.log("📜 Returning all routes");
    res.json(routes);
  }
);

// ✅ HTTPS setup
const sslOptions = {
  key: fs.readFileSync("./10.229.40.124-key.pem"),
  cert: fs.readFileSync("./10.229.40.124.pem"),
};

https.createServer(sslOptions, app).listen(5003, "10.229.40.124", () => {
  console.log(`✅ Route Service (HTTPS) running at https://10.229.40.124:5003`);
});
