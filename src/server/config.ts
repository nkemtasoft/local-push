export const config = {
  port: parseInt(process.env.PORT || "4078", 10),
  maxMessages: parseInt(process.env.MAX_MESSAGES || "1000", 10),
  baseUrl: process.env.BASE_URL || "",
  logLevel: process.env.LOG_LEVEL || "info",
};
