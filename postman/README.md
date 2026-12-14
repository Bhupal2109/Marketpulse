# MarketPulse Postman collection

Import `MarketPulse.postman_collection.json` and `MarketPulse Local.postman_environment.json` into Postman, then select the **MarketPulse Local** environment. The default `baseUrl` is `http://localhost:3000/api`. The environment contains no credentials; enter disposable local test credentials in Postman.

## Suggested local workflow

1. Start the backend with a separate local/test MongoDB database.
2. Register a test sales representative, or use an existing local demo account. Log in with that account; the Login request stores `token` and `userId`.
3. Use an admin token to run admin-only actions. Create a Company, Contact, and Campaign first. Their create requests save `companyId`, `contactId`, and `campaignId`.
4. Create and assign Leads, add Campaign targets, record Activities, and create Tasks. Create requests save their returned IDs in the environment.
5. Notifications are recipient-owned and have no create endpoint. Set `notificationId` to a notification that already exists for the currently authenticated user before using read/delete requests.
6. Use only disposable test records for update/delete examples. Re-login as required to test the four role policies.

## Role-specific access checks

- **Admin:** user administration; Company/Contact/Lead/Campaign/Task management; all read scopes; team and platform analytics.
- **Sales manager:** Company/Contact/Lead/Campaign/Task management; team performance; no user administration.
- **Sales representative:** read CRM data; update a permitted Lead stage and assigned Task status; view only their own Task visibility and sales performance.
- **Marketing manager:** read CRM data; update Campaigns and Campaign targets; create Tasks under the existing task policy; view campaign/dashboard metrics; no sales-team analytics.

The collection contains successful request examples. Requests requiring IDs depend on earlier create/login requests or an ID manually entered in the environment. Public registration only creates sales representatives. Socket.IO is not a REST endpoint; authenticate the Socket.IO handshake with `auth.token` and listen for `notification:new` when testing the separate socket transport.

The collection’s inherited test script checks for HTTP `200`/`201` and a JSON response envelope. Login and resource-creation requests also save returned tokens/IDs for subsequent requests.
