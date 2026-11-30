# Dataverse table: ACT Notification

## Table definition

- Display name: `ACT Notification`
- Plural display name: `ACT Notifications`
- Logical name: `cr714_actnotification`
- Entity set name: `cr714_actnotifications`
- Ownership: User or Team
- Primary name column: `cr714_name`
- Auditing: Enabled
- Change tracking: Enabled
- Activities: Disabled
- Notes and attachments: Disabled

## Columns

| Display name | Logical name | Type | Requirement | Configuration |
|---|---|---|---|---|
| Name | `cr714_name` | Text | Required | 200 characters. Human-readable title. |
| Notification Type | `cr714_type` | Choice | Required | Global choice `cr714_actnotificationtype`. |
| Title | `cr714_title` | Text | Required | 160 characters. |
| Message | `cr714_message` | Multiline text | Required | 2,000 characters, plain text. Do not copy full private notes into this field. |
| Account Number | `cr714_accountnumber` | Text | Optional | 50 characters. Indexed through views/search. |
| ACT Activity ID | `cr714_actactivityid` | Text | Optional | 100 characters. Stores the source `cr714_dt_act_fctblid` GUID when applicable. |
| Sender Email | `cr714_senderemail` | Email | Required | 320 characters. Normalize to lowercase in the client. |
| Sender Name | `cr714_sendername` | Text | Optional | 200 characters. |
| Recipient Email | `cr714_recipientemail` | Email | Required | 320 characters. Normalize to lowercase in the client. |
| Recipient Name | `cr714_recipientname` | Text | Optional | 200 characters. |
| Recipient Role | `cr714_recipientrole` | Choice | Required | Global choice `cr714_actnotificationrecipientrole`. |
| Status | `cr714_status` | Choice | Required | Global choice `cr714_actnotificationstatus`; default Unread. |
| Read On | `cr714_readon` | Date and time | Optional | User local behavior. |
| Dismissed On | `cr714_dismissedon` | Date and time | Optional | User local behavior. |
| Expires On | `cr714_expireson` | Date and time | Optional | User local behavior. Recommended default: created time + 30 days. |
| Action Route | `cr714_actionroute` | Text | Optional | 500 characters. Store an app-relative route such as `#account=123456`, not arbitrary external URLs. |
| Correlation ID | `cr714_correlationid` | Text | Required | 450 characters. Configure as an alternate key to prevent duplicate notifications. |
| Payload Version | `cr714_payloadversion` | Whole number | Required | Minimum 1, default 1. |
| Priority | `cr714_priority` | Choice | Required | Global choice `cr714_actnotificationpriority`; default Normal. |
| Source App | `cr714_sourceapp` | Choice | Required | Global choice `cr714_actnotificationsource`; ACT, Manager Console, System. |

Dataverse automatically supplies `cr714_actnotificationid`, `createdon`, `createdby`, `modifiedon`, `modifiedby`, `ownerid`, `statecode`, and `statuscode`.

## Choice values

### `cr714_actnotificationtype`

| Label | Value |
|---|---:|
| Help Request Created | 100000000 |
| Help Request Responded | 100000001 |
| Help Request Resolved | 100000002 |
| Manager Note Added | 100000003 |
| Account Assigned | 100000004 |
| Action Changed | 100000005 |
| System Message | 100000006 |

### `cr714_actnotificationrecipientrole`

| Label | Value |
|---|---:|
| Representative | 100000000 |
| Manager | 100000001 |
| Administrator | 100000002 |

### `cr714_actnotificationstatus`

| Label | Value |
|---|---:|
| Unread | 100000000 |
| Read | 100000001 |
| Dismissed | 100000002 |
| Expired | 100000003 |

### `cr714_actnotificationpriority`

| Label | Value |
|---|---:|
| Normal | 100000000 |
| High | 100000001 |
| Urgent | 100000002 |

### `cr714_actnotificationsource`

| Label | Value |
|---|---:|
| ACT | 100000000 |
| Manager Console | 100000001 |
| System | 100000002 |

## Alternate key

Create alternate key `cr714_actnotification_correlationid_key` with one column:

- `cr714_correlationid`

The key can take several minutes to become active. Do not enable notification writes until its status is Active.

## Views

Create these public views:

1. **Unread ACT Notifications**
   - Status equals Unread
   - Expires On is blank or later than current time
   - Sort by Created On descending
2. **My ACT Notifications**
   - Owner equals current user
   - Sort by Created On descending
3. **Expired ACT Notifications**
   - Status equals Expired or Expires On is earlier than current time
4. **Notification Diagnostics**
   - Include Correlation ID, recipient, type, status, source, Created On, and modified details

## Security role privileges

Create or extend an `ACT User` role:

- Create: User level
- Read: Business Unit or Organization level, depending on manager hierarchy requirements
- Write: User level
- Delete: None for normal users
- Append and Append To: User level
- Assign: None for normal users
- Share: None for normal users

Use a server-side flow or plug-in for stronger recipient isolation if users have organization-level read access. Client-side filtering alone is not a security boundary.

## Retention

Run a daily Power Automate cloud flow:

1. Mark Unread or Read rows as Expired when `cr714_expireson` is earlier than `utcNow()`.
2. Delete Expired rows older than 30 additional days, or retain them according to the organization's audit policy.
3. Process rows in bounded pages to avoid Dataverse service-protection limits.

## Issue lifecycle extension

Add these columns so one notification row remains the issue thread until closure:

| Display name | Logical name | Type | Requirement | Purpose |
|---|---|---|---|---|
| Thread ID | `cr714_threadid` | Text (100) | Required | Stable issue identifier. |
| Thread Status | `cr714_threadstatus` | Choice | Required | Open, Responded, Closed. |
| Opened On | `cr714_openedon` | Date and time | Required | Beginning of the issue. |
| Last Response On | `cr714_lastresponseon` | Date and time | Optional | Controls the 24-hour continuation rule. |
| Closed On | `cr714_closedon` | Date and time | Optional | Manager closure time. |
| Manager Response | `cr714_managerresponse` | Multiline text (4,000) | Optional | Most recent manager response. |
| Transcript | `cr714_transcript` | Multiline text (20,000) | Optional | Append-only readable issue history stored on the same row. |

Create global choice `cr714_actissuethreadstatus`: Open `100000000`, Responded `100000001`, Closed `100000002`.

### 24-hour rule

- Reuse and PATCH the newest non-closed issue row for the same account and ACT activity when its latest activity is less than 24 hours old.
- Create a new issue row when no open row exists or the previous interaction is 24 hours old or older.
- When the manager closes the issue, set Thread Status to Closed, set Closed On, and PATCH the related `cr714_dt_act_fctbls` row by prepending a `[Manager Intervention]` block to `cr714_managernotes`.
