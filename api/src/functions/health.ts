import { app, HttpResponseInit, InvocationContext } from "@azure/functions";
import { db } from "../db";

app.http("health", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async (_request, context: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await db().query("SELECT 1");
      return { jsonBody: { ok: true } };
    } catch (error) {
      context.error("database unreachable", error);
      return { status: 503, jsonBody: { ok: false } };
    }
  },
});
