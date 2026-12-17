// Demo fixture for the ACT Manager Console guide and probes.
// Stubs Microsoft sign-in and Dataverse so the guide can show the live UI without a tenant.
// The data lives in manager-fixture-data.json so the local shelf serves the same fixture.
import { readFileSync } from "node:fs";
import { observersScript, sessionScript } from "./act-fixture.mjs";

export { observersScript, sessionScript };

const DATA = JSON.parse(readFileSync(new URL("./manager-fixture-data.json", import.meta.url), "utf8"));
export const REP = DATA.rep || "Test Manager";

const ROSTER = DATA.roster;
const MASONVILLE_AM = DATA.accounts;
const ACTIVITIES = DATA.activities;
const NOTIFICATION = DATA.notification;

const respond = (route, body) => route.fulfill({ status: 200, contentType: "application/json; charset=utf-8", body: JSON.stringify(body) });

export async function installRoutes(page) {
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const host = url.hostname;
    if (host === "127.0.0.1" || host === "localhost") return route.continue();
    if (url.href.includes("msal-browser")) return route.fulfill({ status: 200, contentType: "text/javascript", body: "/* stubbed by sessionScript */" });
    if (host.endsWith("crm.dynamics.com")) {
      const method = request.method();
      if (method === "GET") {
        if (url.pathname.includes("cr714_employeeinformation1s")) return respond(route, { value: ROSTER });
        if (url.pathname.includes("cr714_accountmanagementdatasets")) {
          const match = decodeURIComponent(url.href).match(/cr714_accountnum eq '([^']+)'/);
          const rows = match ? MASONVILLE_AM.filter((a) => a.cr714_accountnum === match[1]) : MASONVILLE_AM;
          return respond(route, { value: rows });
        }
        if (url.pathname.includes("cr714_dt_act_fctbls")) {
          const match = decodeURIComponent(url.href).match(/cr714_accountnumber eq '([^']+)'/);
          const rows = match ? ACTIVITIES.filter((a) => a.cr714_accountnumber === match[1]) : ACTIVITIES;
          return respond(route, { value: rows });
        }
        if (url.pathname.includes("cr714_actnotifications")) return respond(route, { value: [NOTIFICATION] });
        return respond(route, { value: [] });
      }
      if (method === "PATCH") return route.fulfill({ status: 204, contentType: "application/json; charset=utf-8", body: JSON.stringify({ ...JSON.parse(request.postData() || "{}"), cr714_actnotificationid: "dddddddd-0000-0000-0000-000000000001" }) });
      if (method === "POST") return route.fulfill({ status: 201, contentType: "application/json; charset=utf-8", body: JSON.stringify({ ...JSON.parse(request.postData() || "{}"), cr714_actnotificationid: "cccccccc-0000-0000-0000-000000000001" }) });
      return route.abort();
    }
    return route.abort();
  });
}
