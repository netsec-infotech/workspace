# Omnichannel Architecture (Release 2.1)

## Database Tables (`008_release_2_1_omnichannel`)
- `omni_channels` — connection registry & honest status (`operational`, `configured`, `awaiting_credentials`) for WhatsApp Business, Instagram Business, Facebook Messenger, Gmail, Microsoft 365 Outlook, and Website Live Chat.
- `omni_conversations` — normalized tenant-scoped conversation list linked optionally to `crm_leads`.
- `omni_messages` — normalized inbound/outbound/internal-note message stream with delivery status.
- `omni_templates` — reusable quick-reply templates.
- `omni_automation_rules` — trigger/keyword/action automation rules.
- `omni_webhook_events` — idempotent webhook log preventing duplicate delivery processing.

## API Endpoints (`/api/omnichannel`)
- `GET /meta`, `GET /channels`, `POST /channels/:id/verify`
- `GET /conversations`, `GET /conversations/:id`, `PATCH /conversations/:id`
- `POST /conversations/:id/messages`, `POST /conversations/:id/convert-to-lead`, `POST /conversations/:id/ai-suggest`
- `GET/POST/DELETE /templates`, `GET/POST/PATCH/DELETE /automations`, `GET /analytics`
- `POST /webhooks/:channel` (idempotent)
