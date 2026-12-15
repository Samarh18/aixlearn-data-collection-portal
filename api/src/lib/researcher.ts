import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { db } from "../db";
import { fail } from "./http";
import { getSession, Session } from "./session";

type Handler = (request: HttpRequest, session: Session) => Promise<HttpResponseInit>;

export function researcherRoute(name: string, route: string, methods: ("GET" | "POST" | "PUT" | "DELETE")[], handler: Handler) {
  app.http(name, {
    route, methods, authLevel: "anonymous",
    handler: async (request: HttpRequest) => {
      const session = await getSession(request);
      if (!session) return fail(401, "signedOut");
      return session.role === "researcher" ? handler(request, session) : fail(403, "researchersOnly");
    },
  });
}

export const audit = (actor: string, action: string, target: string) =>
  db().query("INSERT INTO audit_log (actor, action, target) VALUES ($1, $2, $3)", [actor, action, target]);

