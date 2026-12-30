import { researcherRoute } from "../lib/researcher";

// What the study costs on Azure: last month and this month so far, by service. Read from Azure's Cost Management
// with the function app's own identity (role "Cost Management Reader" on the resource group). Azure only updates
// the figures about once a day, so the answer is kept for an hour. Nothing personal is involved.

type Totals = { total: number; services: { name: string; cost: number }[] };
type Answer = { currency: string; lastMonth: { label: string; } & Totals; thisMonth: { label: string } & Totals; updated: string };
let cached: { at: number; answer: Answer } | null = null;

async function token(): Promise<string> {
  const res = await fetch(`${process.env.IDENTITY_ENDPOINT}?resource=${encodeURIComponent("https://management.azure.com/")}&api-version=2019-08-01`, {
    headers: { "X-IDENTITY-HEADER": process.env.IDENTITY_HEADER ?? "" },
  });
  if (!res.ok) throw new Error(`identity ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function query(scope: string, bearer: string, from: Date, to: Date): Promise<{ currency: string } & Totals> {
  const body = {
    type: "ActualCost", timeframe: "Custom", timePeriod: { from: from.toISOString(), to: to.toISOString() },
    dataset: { granularity: "None", aggregation: { totalCost: { name: "Cost", function: "Sum" } }, grouping: [{ type: "Dimension", name: "ServiceName" }] },
  };
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://management.azure.com${scope}/providers/Microsoft.CostManagement/query?api-version=2023-03-01`, {
      method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.status === 429 && attempt < 2) { await new Promise(r => setTimeout(r, 3000)); continue; }
    if (res.status === 401 || res.status === 403) throw new Error("denied");
    if (!res.ok) throw new Error(`cost ${res.status}`);
    const rows = ((await res.json()) as { properties: { rows: [number, string, string][] } }).properties.rows;
    const services = rows.map(([cost, name]) => ({ name, cost })).filter(s => s.cost >= 0.005).sort((a, b) => b.cost - a.cost);
    return { currency: rows[0]?.[2] ?? "USD", total: rows.reduce((sum, r) => sum + r[0], 0), services };
  }
}

const monthName = (d: Date) => d.toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });

researcherRoute("research-costs", "research/costs", ["GET"], async () => {
  if (!process.env.IDENTITY_ENDPOINT || !process.env.WEBSITE_OWNER_NAME || !process.env.WEBSITE_RESOURCE_GROUP) {
    return { jsonBody: { available: false } };   // running on a development computer
  }
  if (!cached || Date.now() - cached.at > 60 * 60 * 1000) {
    const scope = `/subscriptions/${process.env.WEBSITE_OWNER_NAME.split("+")[0]}/resourceGroups/${process.env.WEBSITE_RESOURCE_GROUP}`;
    const now = new Date();
    const thisStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const lastStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    try {
      const bearer = await token();
      const last = await query(scope, bearer, lastStart, new Date(thisStart.getTime() - 1000));
      const current = await query(scope, bearer, thisStart, now);
      cached = { at: Date.now(), answer: {
        currency: current.currency || last.currency,
        lastMonth: { label: monthName(lastStart), total: last.total, services: last.services },
        thisMonth: { label: monthName(thisStart), total: current.total, services: current.services },
        updated: now.toISOString(),
      } };
    } catch (error) {
      const denied = (error as Error).message === "denied";
      return { jsonBody: { available: false, reason: denied
        ? "The portal is not yet allowed to read the costs. An Azure administrator needs to give the function app the “Cost Management Reader” role on the resource group."
        : "Azure did not answer. Try again in a few minutes." } };
    }
  }
  return { jsonBody: { available: true, ...cached.answer } };
});
