


// import express from "express";
// import cors from "cors";
// import fs from "fs";
// import https from "https";
// import fetch from "node-fetch";
// import dotenv from "dotenv";
// import { keycloakAuth } from "./middleware/keycloakAuth.js";

// dotenv.config();
// // process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // allow mkcert HTTPS in dev

// const app = express();
// app.use(express.json());
// app.use(cors({ origin: (origin, cb) => cb(null, true), credentials: true }));

// // Log all requests
// app.use((req, res, next) => {
//   console.log(`📥 [Booking-Service] ${req.method} ${req.originalUrl}`);
//   next();
// });

// /**
//  * 🔄 Helper: Exchange frontend user token for route-service token
//  */
// /**
//  * 🔄 Helper: Exchange frontend user token for route-service token
//  */
// async function exchangeToken(userToken) {
//   const tokenUrl = `${process.env.KEYCLOAK_URL}/realms/${process.env.REALM}/protocol/openid-connect/token`;

//   const params = new URLSearchParams();
//   params.append("grant_type", "urn:ietf:params:oauth:grant-type:token-exchange");
//   params.append("client_id", process.env.CLIENT_ID); // booking-service client ID
//   params.append("client_secret", process.env.CLIENT_SECRET);
//   params.append("subject_token", userToken);
//   params.append("subject_token_type", "urn:ietf:params:oauth:token-type:access_token"); // ✅ required
//   params.append("requested_token_type", "urn:ietf:params:oauth:token-type:access_token");
//   params.append("audience", process.env.ROUTE_SERVICE_CLIENT_ID || "route-service");

//   console.log(`🔁 [Token-Exchange] Requesting new token for audience: ${process.env.ROUTE_SERVICE_CLIENT_ID}`);

//   const response = await fetch(tokenUrl, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/x-www-form-urlencoded",
//       Accept: "application/json",
//     },
//     body: params,
//     agent: new https.Agent({ rejectUnauthorized: false }),
//   });

//   const data = await response.json();

//   if (!response.ok || !data.access_token) {
//     console.error("❌ [Token-Exchange] Failed:", data);
//     throw new Error(data.error_description || data.error || "Token exchange failed");
//   }

//   console.log("✅ [Token-Exchange] Successfully obtained route-service token");
//   console.log(`🔹 Expires in: ${data.expires_in}s`);
//   return data.access_token;
// }

// /**
//  * ✅ Secure booking endpoint
//  */
// app.post(
//   "/api/bookings",
//   keycloakAuth({
//     KEYCLOAK_URL: process.env.KEYCLOAK_URL,
//     REALM: process.env.REALM,
//   }),
//   async (req, res) => {
//     const { from, to, date, passengers } = req.body;
//     if (!from || !to || !date)
//       return res.status(400).json({ error: "Missing booking data" });

//     const userToken = req.headers.authorization?.split(" ")[1];
//     try {
//       // Step 1️⃣: Exchange token for route-service access
//       const routeServiceToken = await exchangeToken(userToken);

//       // Step 2️⃣: Fetch route details securely
//       const routeServiceURL = `${process.env.ROUTE_SERVICE_URL}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
//       console.log(`🌐 [Booking-Service] Fetching route from: ${routeServiceURL}`);

//       const routeResponse = await fetch(routeServiceURL, {
//         method: "GET",
//         headers: {
//           "Content-Type": "application/json",
//           Authorization: `Bearer ${routeServiceToken}`,
//         },
//         agent: new https.Agent({ rejectUnauthorized: false }),
//       });

//       if (!routeResponse.ok) {
//         const errorText = await routeResponse.text();
//         console.error(`❌ [Route-Service] Error:`, errorText);
//         return res.status(502).json({ error: "Failed to fetch route data" });
//       }

//       const routes = await routeResponse.json();
//       const route = routes.find(
//         (r) =>
//           r.from.toLowerCase() === from.toLowerCase() &&
//           r.to.toLowerCase() === to.toLowerCase()
//       );

//       if (!route) return res.status(404).json({ error: "Route not found" });

//       console.log(`🛤️ Route found: ${route.from} → ${route.to}, Fare ₹${route.fare}`);
//       console.log(`✅ Booking confirmed for user: ${req.user.username}`);

//       return res.json({
//         message: "Booking successful",
//         booking: {
//           from,
//           to,
//           date,
//           passengers,
//           fare: route.fare,
//           user: req.user.username,
//         },
//       });
//     } catch (error) {
//       console.error("❌ [Booking-Service] Error:", error.message);
//       return res.status(500).json({ error: "Booking failed", details: error.message });
//     }
//   }
// );

// // HTTPS setup
// const sslOptions = {
//   key: fs.readFileSync("./10.229.40.124-key.pem"),
//   cert: fs.readFileSync("./10.229.40.124.pem"),
// };

// https.createServer(sslOptions, app).listen(5002, "10.229.40.124", () => {
//   console.log(`✅ Booking Service (HTTPS) running at https://10.229.40.124:5002`);
// });





import express from "express";
import cors from "cors";
import fs from "fs";
import https from "https";
import fetch from "node-fetch";
import dotenv from "dotenv";
import { verifyDPoP } from "./middleware/dpopVerify.js"; // ✅ use new DPoP middleware
import { createDPoPProof, initDPoPKeys } from "./utils/dpopHelper.js"; // ✅ new import

dotenv.config();
// process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // allow mkcert HTTPS in dev

const app = express();
app.use(express.json());
app.use(cors({ origin: (origin, cb) => cb(null, true), credentials: true }));

// Log all requests
app.use((req, res, next) => {
  console.log(`📥 [Booking-Service] ${req.method} ${req.originalUrl}`);
  next();
});

/**
 * 🔄 Helper: Exchange frontend user token for route-service token
 */
async function exchangeToken(userToken) {
  const tokenUrl = `${process.env.KEYCLOAK_URL}/realms/${process.env.REALM}/protocol/openid-connect/token`;

  // Initialize DPoP keys for this service
  await initDPoPKeys();

  // Create proof for this token request
  const dpopProof = await createDPoPProof("POST", tokenUrl);

  const params = new URLSearchParams();
  params.append("grant_type", "urn:ietf:params:oauth:grant-type:token-exchange");
  params.append("client_id", process.env.CLIENT_ID);
  params.append("client_secret", process.env.CLIENT_SECRET);
  params.append("subject_token", userToken);
  params.append("subject_token_type", "urn:ietf:params:oauth:token-type:access_token");
  params.append("requested_token_type", "urn:ietf:params:oauth:token-type:access_token");
  params.append("audience", process.env.ROUTE_SERVICE_CLIENT_ID || "route-service");

  console.log(`🔁 [Token-Exchange] Requesting new token for audience: ${process.env.ROUTE_SERVICE_CLIENT_ID}`);

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      DPoP: dpopProof, // ✅ attach DPoP proof
    },
    body: params,
    agent: new https.Agent({ rejectUnauthorized: false }),
  });

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    console.error("❌ [Token-Exchange] Failed:", data);
    throw new Error(data.error_description || data.error || "Token exchange failed");
  }

  console.log("✅ [Token-Exchange] Successfully obtained route-service token");
  console.log(`🔹 Expires in: ${data.expires_in}s`);
  return data.access_token;
}

/**
 * ✅ Secure booking endpoint (DPoP protected)
 */
app.post(
  "/api/bookings",
  verifyDPoP({
    KEYCLOAK_URL: process.env.KEYCLOAK_URL,
    REALM: process.env.REALM,
  }),
  async (req, res) => {
    const { from, to, date, passengers } = req.body;
    if (!from || !to || !date)
      return res.status(400).json({ error: "Missing booking data" });

    const userToken = req.headers.authorization?.split(" ")[1];

    try {
      // Step 1️⃣: Exchange token for route-service access
      const routeServiceToken = await exchangeToken(userToken);

      // Step 2️⃣: Fetch route details securely
      const routeServiceURL = `${process.env.ROUTE_SERVICE_URL}?from=${encodeURIComponent(
        from
      )}&to=${encodeURIComponent(to)}`;
      console.log(`🌐 [Booking-Service] Fetching route from: ${routeServiceURL}`);

      const routeResponse = await fetch(routeServiceURL, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${routeServiceToken}`,
        },
        agent: new https.Agent({ rejectUnauthorized: false }),
      });

      if (!routeResponse.ok) {
        const errorText = await routeResponse.text();
        console.error(`❌ [Route-Service] Error:`, errorText);
        return res.status(502).json({ error: "Failed to fetch route data" });
      }

      const routes = await routeResponse.json();
      const route = routes.find(
        (r) =>
          r.from.toLowerCase() === from.toLowerCase() &&
          r.to.toLowerCase() === to.toLowerCase()
      );

      if (!route) return res.status(404).json({ error: "Route not found" });

      console.log(
        `🛤️ Route found: ${route.from} → ${route.to}, Fare ₹${route.fare}`
      );
      console.log(`✅ Booking confirmed for user: ${req.user.username}`);

      return res.json({
        message: "Booking successful",
        booking: {
          from,
          to,
          date,
          passengers,
          fare: route.fare,
          user: req.user.username,
        },
      });
    } catch (error) {
      console.error("❌ [Booking-Service] Error:", error.message);
      return res
        .status(500)
        .json({ error: "Booking failed", details: error.message });
    }
  }
);

// HTTPS setup
const sslOptions = {
  key: fs.readFileSync("./10.229.40.124-key.pem"),
  cert: fs.readFileSync("./10.229.40.124.pem"),
};

https.createServer(sslOptions, app).listen(5002, "10.229.40.124", () => {
  console.log(
    `✅ Booking Service (HTTPS) running at https://10.229.40.124:5002`
  );
});
