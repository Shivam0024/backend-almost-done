import fs from "fs";

export const logRequest = () => (req, res, next) => {
  const userId = req.user?.id || "unknown";
  const log = `${new Date().toISOString()} | User: ${userId} | Service: booking-service | Endpoint: ${req.originalUrl}\n`;
  fs.appendFileSync("booking-logs.txt", log);
  next();
};
