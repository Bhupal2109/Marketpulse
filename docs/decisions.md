# Initial decisions

## JavaScript across all applications

Use JavaScript for the frontend and backend, as required for the initial project.

## Three independent applications in one repository

Keep the CRM frontend, demo website, and API in separate directories. Each has its own package manifest so it can be installed and run independently.

## React with Vite for both frontends

Use React for the two user interfaces and Vite for local development and production builds.

## Express backend

Use Express for the Node.js API. Keep app configuration separate from the server startup entry point, and expose a small health endpoint as the initial API.

## Defer domain features

Database connectivity, authentication, CRM features, and analytics are outside the initial project setup and are deferred to later tasks.

## Initial Company schema choices

Company-specific field rules were not specified in the initial database design. The Company model therefore uses optional trimmed strings for website, industry, companySize, location, and description; `companySize` remains a string so it can represent a category or employee range. Only name is required. `intentScore` is a number defaulting to zero and bounded from 0 to 100. `owner` is an optional ObjectId reference to User, with an index to support owner-based lookups. Company names are not unique, and no speculative website validation or enums are imposed.

## Campaign schema choices

Campaign type values use the proposed set: `email`, `social_media`, `paid_ads`, `webinar`, `event`, `content`, and `other`. Status values are `draft`, `active`, `paused`, and `completed`, with `draft` as the default. Budget defaults to zero and cannot be negative. A required indexed owner references User. Campaign names are not unique. Start and end dates are optional; when both are present, endDate must be on or after startDate. An end date without a start date is allowed because neither field is independently required.

## Campaign account targeting permissions

Campaign–Company targeting is a separate resource from Campaign CRUD. Admins, sales managers, and marketing managers can add and remove target relationships; all four roles can view them. Sales representatives are read-only. This feature-specific policy does not change the Campaign CRUD permissions: admins and sales managers create/delete Campaigns, all four roles read Campaigns, and admins, sales managers, and marketing managers update Campaigns. A `CampaignAccount` join collection represents each relationship, with a unique `{ campaign, company }` pair and `addedBy` recorded from the authenticated JWT subject.

## Campaign attribution and analytics

Campaign attribution is explicit and optional. Leads and Activities may reference a Campaign directly; a Lead is never attributed merely because its Company is targeted by a Campaign. An engaged targeted Company must have an Activity explicitly linked to both that Campaign and Company, and the Company must currently be in the CampaignAccount targeting collection. Legacy Leads and Activities without a Campaign reference remain valid and are not included in campaign-specific counts. Campaign conversion rate uses converted, explicitly attributed Leads divided by all explicitly attributed Leads, and is zero when the denominator is zero.

## Task API permissions

Task access is based on the authenticated role and the Task's `createdBy` and `assignedTo` references. Admins and sales managers can create, assign, view, update, and delete any Task. Marketing managers can create Tasks, assign Tasks they created, view Tasks they created or are assigned, update details/delete only Tasks they created, and update status on Tasks they created or are assigned. Sales representatives cannot create or assign Tasks; they can view Tasks they created or are assigned and update status only on Tasks assigned to them. Sales representatives cannot update task details or delete Tasks. For `PUT /api/tasks/:id`, a body containing only `status` uses the status permission; a body with task detail fields uses the detail permission.

## Notification real-time delivery

Socket.IO is backend infrastructure attached to the existing HTTP server. Authentication uses the same JWT secret and subject claim as HTTP authentication. Recipient isolation uses one room per authenticated user.

The live service is intentionally transport-only: it does not create notifications, add mutation triggers, or require frontend integration. A future notification producer may persist a Notification and call `emitNotificationToRecipient(notificationId)` after the recipient record exists.

## Current-user checks and token revocation

Protected HTTP and Socket.IO connections verify the User still exists and that the JWT role and hidden `tokenVersion` match the current record. Incrementing `tokenVersion` on password or role changes invalidates previously issued JWTs without changing their one-day expiry format. Existing tokens that predate the claim are treated as version 0 for compatibility. Live sockets are disconnected when credentials/role change or the account is deleted.

## Public tracking is visitor-only

The unauthenticated website tracking endpoint records visitor events only. It rejects caller-supplied Company and Campaign attribution and does not update intent scores. This prevents anonymous callers from creating trusted CRM attribution; authenticated Activity creation remains available under its existing permission policy.

## Bounded process-local request throttling

Login and public tracking use a dependency-free, bounded, in-memory IP limiter. The limits are 10 login attempts per 15 minutes and 60 tracking requests per minute. This is intentionally local to each backend process; deployments with multiple instances need a shared rate-limit store or an upstream equivalent for consistent enforcement. HSTS is emitted only when Express sees a secure request; TLS-terminating proxies should set it at the edge unless proxy trust is configured.
