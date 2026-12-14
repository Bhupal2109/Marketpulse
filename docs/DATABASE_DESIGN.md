# Database design

## User model

`backend/src/models/User.js` defines user documents. Registration normalizes the email, hashes the password before saving, and assigns the public-registration role. Login issues a one-day JWT; protected HTTP and Socket.IO authentication also check the current User role and `tokenVersion`.

| Field | Type | Rules |
| --- | --- | --- |
| `name` | String | Required and trimmed |
| `email` | String | Required, trimmed, lowercased, valid email format, and unique |
| `password` | String | Required, at least 8 characters, bcrypt hash, excluded from query results by default |
| `role` | String | Required; one of `admin`, `sales_manager`, `sales_representative`, or `marketing_manager` |
| `tokenVersion` | Number | Internal credential version; defaults to `0`, nonnegative, excluded from query results by default |

Mongoose timestamps automatically add `createdAt` and `updatedAt`. The email's `unique: true` schema option declares a unique database index; registration also checks normalized email and central error handling returns a conflict for duplicate-key errors.

The model does not hash passwords itself. Controllers use the bcrypt helpers in `backend/src/utils/password.js` before saving and explicitly select `+password` only for login/password verification. Password or role changes increment `tokenVersion`, invalidating older tokens; the counter and password hash are not returned by user APIs.

## Company model

`backend/src/models/Company.js` defines company records. Company-specific rules were not present in the initial database design, so the following simple choices are recorded for this implementation:

| Field | Type | Rules |
| --- | --- | --- |
| `name` | String | Required and trimmed; not globally unique |
| `website` | String | Optional and trimmed |
| `industry` | String | Optional and trimmed |
| `companySize` | String | Optional and trimmed, allowing labels or employee ranges |
| `location` | String | Optional and trimmed |
| `description` | String | Optional and trimmed |
| `intentScore` | Number | Defaults to `0`; minimum `0`, maximum `100` |
| `owner` | ObjectId | Optional reference to the `User` model |

Mongoose timestamps maintain `createdAt` and `updatedAt`. The optional owner field has a single index to support looking up companies by owner. No other index, URL-format rule, company-size enum, or company-name uniqueness constraint is defined. The owner reference identifies the related User but does not itself enforce that the referenced user exists.

## Contact model

`backend/src/models/Contact.js` defines contact documents and references the company and optional owner by ObjectId:

| Field | Type | Rules |
| --- | --- | --- |
| `firstName` | String | Required and trimmed |
| `lastName` | String | Required and trimmed |
| `email` | String | Required, trimmed, lowercased, and validated with the same basic email pattern as User; not globally unique |
| `phone` | String | Optional and trimmed |
| `jobTitle` | String | Optional and trimmed |
| `company` | ObjectId | Required reference to `Company`, indexed |
| `owner` | ObjectId | Optional reference to `User`, indexed |

Mongoose timestamps maintain `createdAt` and `updatedAt`. Each Contact references one Company; one Company can be referenced by many Contact documents. Email is not unique because different companies may have contacts with the same email address. The indexes support lookups by company and owner; neither reference automatically verifies that the referenced document exists.

## Lead model

`backend/src/models/Lead.js` defines leads with the following fields:

| Field | Type | Rules |
| --- | --- | --- |
| `firstName` | String | Required and trimmed |
| `lastName` | String | Required and trimmed |
| `email` | String | Required, trimmed, lowercased, and validated with the same basic email pattern; not globally unique |
| `phone` | String | Optional and trimmed |
| `company` | ObjectId | Required reference to `Company`, indexed |
| `campaign` | ObjectId | Optional reference to `Campaign`, indexed; explicit campaign attribution |
| `contact` | ObjectId | Optional reference to `Contact`, indexed |
| `owner` | ObjectId | Optional reference to `User`, indexed |
| `source` | String | One of `website`, `referral`, `social_media`, `email_campaign`, `advertisement`, or `other`; defaults to `other` |
| `stage` | String | One of `new`, `contacted`, `qualified`, `proposal`, `converted`, or `lost`; defaults to `new`, indexed |
| `notes` | String | Optional and trimmed |

Mongoose timestamps maintain `createdAt` and `updatedAt`. A Lead must reference one Company, and a Company may be referenced by many Leads. A Lead may optionally reference one Campaign, Contact, and User owner. The Campaign reference records direct attribution; targeting a Lead's Company with a Campaign does not attribute the Lead. The Lead API verifies that a supplied Campaign exists. Other ObjectId references declare relationships but do not themselves check that the referenced documents exist. Lead email has no unique constraint.

## Activity model

`backend/src/models/Activity.js` records website activity events. Its `company` reference is optional, and `visitorId` is also optional; a document-level validation hook requires at least one of them. This permits company-associated activity, anonymous visitor-associated activity, or activity associated with both, while rejecting an activity with neither association.

| Field | Type | Rules |
| --- | --- | --- |
| `company` | ObjectId | Optional reference to `Company`; indexed |
| `campaign` | ObjectId | Optional reference to `Campaign`; indexed for explicit event attribution |
| `visitorId` | String | Optional and trimmed; indexed |
| `eventType` | String | Required; one of `homepage_visit`, `product_page_visit`, `pricing_page_visit`, `brochure_download`, `contact_form_submission`, or `repeat_visit`; indexed |
| `visitedPage` | String | Required and trimmed |
| `sessionId` | String | Required and trimmed; indexed |
| `occurredAt` | Date | Defaults to the time the Activity document is created; indexed to support time-based activity queries |
| `metadata` | Mixed | Optional flexible event-specific data; defaults to an empty object |

Mongoose timestamps separately maintain `createdAt` and `updatedAt`; `occurredAt` represents when the event happened and can be supplied independently. No Activity field has a uniqueness constraint. Activity APIs verify that a supplied Campaign and Company exist. A Campaign reference is explicit attribution; an Activity without it remains valid but unattributed. Campaign analytics counts a company as engaged only when an Activity references both that Campaign and a Company currently targeted by it. ObjectId references in the schema do not themselves confirm that referenced documents exist.

## Campaign model

`backend/src/models/Campaign.js` stores marketing campaign information:

| Field | Type | Rules |
| --- | --- | --- |
| `name` | String | Required and trimmed |
| `description` | String | Optional and trimmed |
| `type` | String | Required; one of `email`, `social_media`, `paid_ads`, `webinar`, `event`, `content`, or `other` |
| `budget` | Number | Defaults to `0`; minimum `0` |
| `status` | String | One of `draft`, `active`, `paused`, or `completed`; defaults to `draft` |
| `startDate` | Date | Optional |
| `endDate` | Date | Optional; cannot be earlier than `startDate` when both are supplied |
| `owner` | ObjectId | Required reference to `User`; indexed |

Mongoose timestamps maintain `createdAt` and `updatedAt`. The User reference declares the relationship but does not verify that the referenced User exists. Campaign names are not unique and there are no additional campaign fields or indexes.

## CampaignAccount model

`backend/src/models/CampaignAccount.js` stores the many-to-many relationship between Campaigns and Companies:

| Field | Type | Rules |
| --- | --- | --- |
| `campaign` | ObjectId | Required reference to `Campaign` |
| `company` | ObjectId | Required reference to `Company` |
| `addedBy` | ObjectId | Required reference to `User`; set by the authenticated API caller |

Mongoose timestamps maintain `createdAt` and `updatedAt`. A unique compound index on `{ campaign: 1, company: 1 }` prevents the same Company from being added to a Campaign more than once and supports lookup by campaign. A separate index on `company` supports reverse lookups of the campaigns targeting a Company. References declare model relationships; they do not enforce that the referenced documents continue to exist if deleted elsewhere.

## Task model

`backend/src/models/Task.js` defines CRM tasks:

| Field | Type | Rules |
| --- | --- | --- |
| `title` | String | Required and trimmed |
| `description` | String | Optional and trimmed |
| `assignedTo` | ObjectId | Required reference to `User`; indexed |
| `createdBy` | ObjectId | Required reference to `User` |
| `dueDate` | Date | Optional |
| `priority` | String | One of `low`, `medium`, or `high`; defaults to `medium` |
| `status` | String | One of `pending`, `in_progress`, `completed`, or `cancelled`; defaults to `pending`; indexed |
| `company` | ObjectId | Optional reference to `Company` |
| `lead` | ObjectId | Optional reference to `Lead` |

Mongoose timestamps maintain `createdAt` and `updatedAt`. The `assignedTo` and `status` indexes support common task assignment and status queries. The User, Company, and Lead references declare relationships but do not verify referenced-document existence in model validation.

## Notification model

`backend/src/models/Notification.js` defines notifications addressed to a User:

| Field | Type | Rules |
| --- | --- | --- |
| `recipient` | ObjectId | Required reference to `User` |
| `type` | String | Required; one of `task_assigned`, `task_updated`, `task_completed`, `lead_assigned`, `lead_updated`, `campaign_updated`, or `company_activity` |
| `title` | String | Required and trimmed |
| `message` | String | Required and trimmed |
| `relatedTask` | ObjectId | Optional reference to `Task` |
| `relatedLead` | ObjectId | Optional reference to `Lead` |
| `relatedCompany` | ObjectId | Optional reference to `Company` |
| `relatedCampaign` | ObjectId | Optional reference to `Campaign` |
| `isRead` | Boolean | Defaults to `false` |
| `readAt` | Date | Optional; no automatic relationship to `isRead` is imposed by the model |

Mongoose timestamps maintain `createdAt` and `updatedAt`. Two compound indexes support loading a recipient's notifications newest first and loading that recipient's read/unread notifications newest first: `{ recipient: 1, createdAt: -1 }` and `{ recipient: 1, isRead: 1, createdAt: -1 }`. The ObjectId references declare relationships but do not check that referenced records exist. This model stores notification data only; it does not generate or send notifications.

## Collection relationships and deletion behavior

The main relationships are:

- User → owned Companies, Contacts and Leads; Campaign owner; Task creator/assignee; CampaignAccount `addedBy`; Notification recipient.
- Company → referenced by Contacts, Leads, Activities, CampaignAccount targets and optional Tasks.
- Campaign → referenced explicitly by Leads and Activities; Companies are associated through CampaignAccount.
- Lead → optional Contact, Campaign, User owner and Task references.
- Notification → one recipient and optional Task, Lead, Company or Campaign references.

These are Mongoose ObjectId references, not database-enforced foreign keys. API controllers validate references when creating/updating records according to the endpoint contract. Deleting a record does not cascade or automatically remove references from other collections; API consumers should not assume related records are deleted.
