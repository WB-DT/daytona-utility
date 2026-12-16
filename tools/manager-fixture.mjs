// Demo fixture for the ACT Manager Console guide and probes.
// Stubs Microsoft sign-in and Dataverse so the guide can show the live UI without a tenant.
import { observersScript, sessionScript } from "./act-fixture.mjs";

export { observersScript, sessionScript };
export const REP = "Test Manager";

const ROSTER = [
  {
    cr714_employeeinformation1id: "11111111-1111-1111-1111-111111111111",
    cr714_employeename: "Alex Rivera",
    cr714_primaryemail: "alex@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Test Manager",
    "cr714_supervisors@OData.Community.Display.V1.FormattedValue": "Test Manager",
    statecode: 0,
  },
  {
    cr714_employeeinformation1id: "22222222-2222-2222-2222-222222222222",
    cr714_employeename: "Blair Chen",
    cr714_primaryemail: "blair@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Test Manager",
    statecode: 0,
  },
  {
    cr714_employeeinformation1id: "33333333-3333-3333-3333-333333333333",
    cr714_employeename: "Casey Doyle",
    cr714_primaryemail: "casey@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Other Manager",
    statecode: 0,
  },
];

const MASONVILLE_AM = [
  {
    cr714_accountmanagementdatasetid: "10000000-0000-0000-0000-000000000001",
    cr714_accountnum: "1001",
    cr714_accountname: "Northwind Supply",
    cr714_rep: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
    cr714_action: "Follow up",
    cr714_actionmessage: "Confirm the January reorder date.",
    cr714_address: "14 Maple Avenue, Hartford, CT 06103",
    cr714_emaillatest: "orders@northwind.example.com",
    cr714_emailmost: "buyer@northwind.example.com",
    cr714_followup: "2026-12-18",
    cr714_managernotes: "",
    cr714_namelatest: "Morgan Hale",
    cr714_namemost: "Morgan Hale",
    cr714_phone: "(555) 210-4400",
    cr714_importantaccountinformation: "",
    cr714_accountmanagementnotes: "Confirm reorder timing.",
    statecode: 0,
  },
  {
    cr714_accountmanagementdatasetid: "10000000-0000-0000-0000-000000000002",
    cr714_accountnum: "1002",
    cr714_accountname: "Harbor Logistics",
    cr714_rep: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
    cr714_action: "Help requested",
    cr714_actionmessage: "Customer asked for updated pricing on a bulk order.",
    cr714_address: "88 Harbor Road, New Haven, CT 06511",
    cr714_emaillatest: "pricing@harbor.example.com",
    cr714_emailmost: "buyer@harbor.example.com",
    cr714_followup: "2026-12-19",
    cr714_managernotes: "Watch the renewal window.",
    cr714_namelatest: "Jordan Vale",
    cr714_namemost: "Jordan Vale",
    cr714_phone: "(555) 300-8120",
    cr714_importantaccountinformation: "Key account: quarterly contract",
    cr714_accountmanagementnotes: "Help requested: ask for updated volume pricing.",
    statecode: 0,
  },
  {
    cr714_accountmanagementdatasetid: "10000000-0000-0000-0000-000000000003",
    cr714_accountnum: "1003",
    cr714_accountname: "Cedar Cafe",
    cr714_rep: "Blair Chen",
    cr714_accountrep: "Blair Chen",
    cr714_action: "Follow up",
    cr714_actionmessage: "Share the new cafe supply list.",
    cr714_address: "22 Cedar Street, Providence, RI 02903",
    cr714_emaillatest: "hello@cedarcafe.example.com",
    cr714_emailmost: "owner@cedarcafe.example.com",
    cr714_followup: "2026-12-22",
    cr714_managernotes: "",
    cr714_namelatest: "Riley Shaw",
    cr714_namemost: "Riley Shaw",
    cr714_phone: "(555) 410-3321",
    cr714_importantaccountinformation: "",
    cr714_accountmanagementnotes: "Follow up after the holiday.",
    statecode: 0,
  },
  {
    cr714_accountmanagementdatasetid: "10000000-0000-0000-0000-000000000004",
    cr714_accountnum: "9999",
    cr714_accountname: "Outside Scope Co",
    cr714_rep: "Other Rep",
    cr714_action: "Follow up",
    cr714_actionmessage: "Out of scope for this manager.",
    cr714_address: "1 Other Way, Boston, MA 02108",
    cr714_emaillatest: "other@example.com",
    cr714_emailmost: "other@example.com",
    cr714_followup: "2026-12-20",
    cr714_managernotes: "",
    cr714_namelatest: "Other Contact",
    cr714_namemost: "Other Contact",
    cr714_phone: "(555) 000-0000",
    cr714_importantaccountinformation: "",
    cr714_accountmanagementnotes: "",
    statecode: 0,
  },
];

const activity = (o) => ({
  "@odata.etag": 'W/"etag-1"',
  cr714_activitytype: "Call",
  cr714_effectiveaction: "Follow up",
  cr714_actionmessage: "",
  cr714_notetext: "",
  cr714_managernotes: "",
  cr714_sourcetype: "Call",
  ...o,
});

const ACTIVITIES = [
  activity({
    "@odata.etag": 'W/"etag-1001"',
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000001",
    cr714_accountnumber: "1001",
    cr714_companyname: "Northwind Supply",
    cr714_activitydate: "2026-11-30T10:00:00Z",
    cr714_notetext: "Spoke with the buyer about reorder timing.",
    cr714_repfromnote: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
  }),
  activity({
    "@odata.etag": 'W/"etag-1002"',
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000002",
    cr714_accountnumber: "1002",
    cr714_companyname: "Harbor Logistics",
    cr714_activitydate: "2026-11-29T09:00:00Z",
    cr714_activitytype: "Help Request",
    cr714_notetext: "[Help Request] Need pricing guidance for a bulk order.",
    cr714_repfromnote: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
  }),
  activity({
    "@odata.etag": 'W/"etag-1003"',
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000003",
    cr714_accountnumber: "1003",
    cr714_companyname: "Cedar Cafe",
    cr714_activitydate: "2026-11-20T09:00:00Z",
    cr714_notetext: "Left voicemail with the owner.",
    cr714_repfromnote: "Blair Chen",
    cr714_accountrep: "Blair Chen",
  }),
  activity({
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000004",
    cr714_accountnumber: "9999",
    cr714_companyname: "Outside Scope Co",
    cr714_activitydate: "2026-11-28T09:00:00Z",
    cr714_repfromnote: "Other Rep",
    cr714_accountrep: "Other Rep",
  }),
];

const NOTIFICATION = {
  cr714_actnotificationid: "bbbbbbbb-0000-0000-0000-000000000001",
  cr714_title: "Help requested for 1002",
  cr714_message: "Alex asked for guidance on pricing.",
  cr714_accountnumber: "1002",
  cr714_recipientemail: "manager@company.com",
  cr714_status: 100000000,
  createdon: "2026-11-30T12:00:00Z",
};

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
