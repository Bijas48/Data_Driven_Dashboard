import pinoHttp from "pino-http";
import { logger } from "../utils/logger";

export const httpLogger = pinoHttp({
  logger,
  autoLogging: true,
  customLogLevel: function (res, err) {
    const status = res.statusCode ?? 500; // fallback
    if (status >= 500 || err) return "error";
    if (status >= 400) return "warn";
    return "info";
  },
  serializers: {
    req(req) {
      return {
        method: req.method,
        url: req.url,
      };
    },
    res(res) {
      return {
        statusCode: res.statusCode ?? 0, // pastikan tidak undefined
      };
    },
  },
});
