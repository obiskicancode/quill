# Notification service setup and recovery

Quill queues mail in PostgreSQL. Its worker submits to the Distributed Notification
System (DNS), which owns delivery and provider retries. Publishing a release does
not provision templates or prove inbox delivery.

## Before enabling delivery

1. Create or identify the Quill application in DNS. Provision and activate each
   email template under the code and placeholders in
   [Quill's notification registry](../lib/notifications/registry.ts). The
   [template fixtures](../tests/fixtures/notification-templates.json) are examples,
   not automatic updates to templates already active in DNS. Review the rendered
   templates and activate new versions through the DNS or authorized Quill
   notification template manager.
2. Configure the app and worker from secret storage using the keys in
   [the environment example](../.env.example). Use the DNS API base, delivery
   credentials, Quill's real application UUID, callback signing secret, and a
   confirmed sender identity under NOTIFICATION_FROM. A separate management
   credential is optional and only needed for template management.
3. Configure DNS to send signed callbacks to Quill's /api/notifications/webhook
   endpoint with the agreed secret. Quill polls accepted requests if callbacks
   are delayed. Keep secrets out of logs and test records.
4. In staging, use dedicated test mailboxes for guest and subscribed staff
   recipients. Submit an enquiry and confirm a synthetic booking, check the
   Quill delivery log, confirm receipt, and exercise callback/poll recovery
   before switching live traffic. Ensure the contact-form recipient and
   booking/enquiry subscriptions are active.

## When delivery fails

- Use the notification log and pnpm ops:check to distinguish a DNS rejection,
  pending delivery, and a blocked worker task. Verify Redis, PostgreSQL, DNS
  health, template activation, and sender/credential configuration.
- For a confirmed service failure, use the audited admin resend. Never invent a
  new request ID for an uncertain submission. A repeated still-current request
  uses the original identity; an expired or obsolete guest event is suppressed.
- After fixing configuration, follow the documented worker:resume procedure in
  [Operations](OPERATIONS.md#durable-task-execution-and-recovery) for blocked work.
  Never edit queued payloads to force delivery or recreate payment instructions
  for an expired hold.
- Arrival reminders are intended for the hotel-local day before check-in. If
  that window was missed, Quill suppresses the reminder rather than sending it
  on check-in day. Activate the date-specific arrival template on DNS during
  rollout; updating the fixture does not update an active external template.
