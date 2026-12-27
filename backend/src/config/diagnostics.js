const categories = new Set([
  "CONFIG_DEMO", "CONFIG_ORIGIN", "CONFIG_SMTP", "CONFIG_DATABASE",
  "DB_AUTH", "DB_ROLE", "DB_NETWORK", "DB_TOPOLOGY", "DB_INDEX", "DB_UNAVAILABLE",
]);

export function category(error) {
  if (categories.has(error?.category)) return error.category;
  if (error?.code === 18 || error?.codeName === "AuthenticationFailed" ||
      /bad auth|authentication failed/i.test(error?.message)) return "DB_AUTH";
  if (error?.code === 13) return "DB_ROLE";
  if (error?.name === "MongoParseError") return "CONFIG_DATABASE";
  if (["ENOTFOUND", "ESERVFAIL", "ECONNREFUSED", "ETIMEOUT", "ETIMEDOUT"].includes(error?.code) ||
      /Network|ServerSelection|Timeout/.test(error?.name)) return "DB_NETWORK";
  return "DB_UNAVAILABLE";
}

export function failure(code) {
  return Object.assign(new Error("Service initialization failed"), { category: code });
}

export function diagnostics(code, config = process.env) {
  const keys = ["MONGODB_URI", "WEB_ORIGIN", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"];
  return { status: "unavailable", connected: false, code,
    configured: Object.fromEntries(keys.map(key => [key, Boolean(config[key]?.trim())])) };
}
