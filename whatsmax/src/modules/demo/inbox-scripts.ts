/**
 * Conversation scripts for the demo inbox.
 *
 * Each script is a real support thread a spa would have: the guest opens, the
 * bot or an agent answers, and it ends somewhere believable. `gapMin` is the
 * delay before that turn, so first-response and resolution times come out of
 * the data rather than being invented.
 *
 * Tokens: {{first}} {{treatment}} {{therapist}} {{day}} {{time}} {{price}}.
 */

export type TurnType =
  | "text"
  | "image"
  | "document"
  | "audio"
  | "location"
  | "interactive"
  | "template"
  | "order"

export interface Turn {
  dir: "in" | "out"
  body: string
  /** Minutes since the previous turn. */
  gapMin: number
  type?: TurnType
  /** Outbound sender: "human" (an agent), "bot" (Aria) or "automation". */
  by?: "human" | "bot" | "automation"
  payload?: Record<string, unknown>
}

export interface Script {
  key: string
  /** Inbox labels applied to a conversation built from this script. */
  labels: string[]
  /** How the thread ends — drives status + resolved_at. */
  outcome: "resolved" | "waiting_on_guest" | "waiting_on_us" | "escalated"
  turns: Turn[]
}

export const SCRIPTS: Script[] = [
  {
    key: "new_booking",
    labels: ["Booking"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Hi! Do you have any availability for a {{treatment}} this week?", gapMin: 0 },
      {
        dir: "out",
        by: "bot",
        gapMin: 1,
        type: "interactive",
        body: "Hi {{first}} 🌿 Yes — we have {{day}} at {{time}} and Saturday at 2:00 PM. Which suits you?",
        payload: {
          interactive: {
            type: "button",
            body: { text: "Which suits you?" },
            action: { buttons: [{ type: "reply", reply: { id: "slot_1", title: "{{day}} {{time}}" } }, { type: "reply", reply: { id: "slot_2", title: "Sat 2:00 PM" } }] },
          },
        },
      },
      { dir: "in", body: "{{day}} at {{time}} is perfect.", gapMin: 4 },
      { dir: "out", by: "human", gapMin: 7, body: "Lovely — you're booked in with {{therapist}} for the {{treatment}} ({{price}}). See you {{day}} at {{time}}!" },
      { dir: "in", body: "Thank you! 😊", gapMin: 3 },
    ],
  },
  {
    key: "reschedule",
    labels: ["Booking"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Something's come up — can I move my {{treatment}} on {{day}}?", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 12, body: "Of course, {{first}}. No charge when you give us more than 24 hours. What day works better?" },
      { dir: "in", body: "Same time next week if that's free?", gapMin: 9 },
      { dir: "out", by: "human", gapMin: 4, body: "Done — moved to next {{day}} at {{time}} with {{therapist}}. You'll get a reminder the day before." },
    ],
  },
  {
    key: "price_menu",
    labels: ["Pricing"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "How much is a 60 minute massage?", gapMin: 0 },
      {
        dir: "out",
        by: "bot",
        gapMin: 1,
        body: "Our 60-minute massages are:\n• Swedish — $95\n• Deep Tissue — $120\n• Hot Stone (75 min) — $140\n\nMembers save 10–20%. Want me to check availability?",
      },
      { dir: "in", body: "What does membership include?", gapMin: 6 },
      { dir: "out", by: "bot", gapMin: 1, body: "Gold is $79/month: one 60-minute treatment included, 15% off everything else and a free birthday add-on. Pause any time." },
      { dir: "in", body: "Great, I'll think about it. Thanks!", gapMin: 11 },
    ],
  },
  {
    key: "gift_card",
    labels: ["Sales"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Do you sell gift cards? It's for my mum's birthday", gapMin: 0 },
      { dir: "out", by: "bot", gapMin: 1, body: "We do 🎁 Digital gift cards from $50, delivered by email the moment you buy. Shall I send you the link?" },
      { dir: "in", body: "Yes please", gapMin: 2 },
      { dir: "out", by: "automation", gapMin: 1, body: "Here you go: spagreen.net/gift-cards — choose any amount and add a message. They never expire." },
      { dir: "in", body: "Bought one, thank you!", gapMin: 18 },
      { dir: "out", by: "human", gapMin: 22, body: "She's going to love it. Happy birthday to your mum from all of us 💚" },
    ],
  },
  {
    key: "product_question",
    labels: ["Products"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Is the Lavender Calm Body Oil safe while pregnant?", gapMin: 0 },
      { dir: "out", by: "bot", gapMin: 1, body: "Yes — the Lavender Calm Body Oil ($32) is formulated for sensitive skin and is pregnancy-safe. We'd still suggest a patch test 24 hours before full use." },
      { dir: "in", body: "Perfect, and do you do prenatal massage?", gapMin: 3 },
      { dir: "out", by: "human", gapMin: 14, body: "We do, from the second trimester, with a therapist certified in prenatal work. {{therapist}} has availability {{day}} at {{time}} if you'd like it." },
      { dir: "in", body: "I'd love that", gapMin: 8 },
      { dir: "out", by: "human", gapMin: 3, body: "Booked. See you {{day}}, {{first}} — we'll have the pregnancy bolster ready." },
    ],
  },
  {
    key: "skin_photo",
    labels: ["Consultation"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "My skin has been reacting since the weekend — is a facial a bad idea?", gapMin: 0 },
      { dir: "in", body: "", gapMin: 1, type: "image", payload: { image: { caption: "Left cheek", mime_type: "image/jpeg" } } },
      { dir: "out", by: "human", gapMin: 26, body: "Thanks for the photo, {{first}}. That looks like contact irritation rather than acne. I'd hold off on exfoliation — our Calm & Restore facial is gentler and would suit this week." },
      { dir: "in", body: "Let's do that one then", gapMin: 12 },
      { dir: "out", by: "human", gapMin: 5, body: "Booked with {{therapist}} on {{day}} at {{time}}. Skip retinol for 48 hours beforehand and you'll get much more out of it." },
    ],
  },
  {
    key: "late_arrival",
    labels: ["Booking"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Stuck in traffic, I'm going to be about 15 minutes late 😩", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 3, body: "No panic — {{therapist}} can still give you the full {{treatment}}, we'll just shorten the lounge time. Drive safely." },
      { dir: "in", body: "You're a lifesaver", gapMin: 2 },
    ],
  },
  {
    key: "directions",
    labels: ["General"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Where exactly are you? And is there parking?", gapMin: 0 },
      { dir: "out", by: "bot", gapMin: 1, type: "location", body: "We're at 1180 Sutter Street. There's a garage on the corner of Polk — two hours validated for treatments over 60 minutes.", payload: { location: { latitude: 37.7879, longitude: -122.4194, name: "SpaGreen Wellness", address: "1180 Sutter St, San Francisco, CA 94109" } } },
      { dir: "in", body: "Got it, thanks", gapMin: 4 },
    ],
  },
  {
    key: "complaint",
    labels: ["Complaint", "Escalated"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "I waited 25 minutes past my appointment time yesterday and nobody said anything. That's not what I pay a membership for.", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 18, body: "You're completely right, {{first}}, and I'm sorry. The therapist before you ran over and we should have told you at the desk instead of leaving you waiting." },
      { dir: "out", by: "human", gapMin: 2, body: "I've credited your next {{treatment}} in full and flagged it with the front desk team. Can I book you back in with {{therapist}}?" },
      { dir: "in", body: "That's fair. Yes, next week please.", gapMin: 34 },
      { dir: "out", by: "human", gapMin: 6, body: "Booked for next {{day}} at {{time}}, no charge. Thank you for telling us rather than just leaving." },
    ],
  },
  {
    key: "couples_booking",
    labels: ["Booking", "Sales"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Do you do couples treatments? Anniversary on the 14th", gapMin: 0 },
      { dir: "out", by: "bot", gapMin: 1, body: "Happy anniversary in advance 💚 Our Couples Aromatherapy Ritual is 90 minutes, $300 for two, in the double suite with sparkling wine." },
      { dir: "in", body: "That sounds perfect. 6pm possible?", gapMin: 7 },
      { dir: "out", by: "human", gapMin: 21, body: "6:00 PM on the 14th is free — I've pencilled you in. Would you like the rose petal setup for $25?" },
      { dir: "in", body: "Yes go on then", gapMin: 4 },
      { dir: "out", by: "human", gapMin: 2, body: "All set: Couples Aromatherapy + rose setup, 6:00 PM on the 14th, $325 total. It's going to be lovely." },
    ],
  },
  {
    key: "corporate",
    labels: ["Corporate", "Sales"],
    outcome: "waiting_on_guest",
    turns: [
      { dir: "in", body: "Hi — I run people ops at a 40-person startup. Do you do corporate wellness afternoons?", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 42, body: "We do, {{first}}. Most teams book chair massage + a mindfulness session on site, or take over the spa for an evening. Roughly what date and budget are you working with?" },
      { dir: "in", body: "Mid-November, budget around $4,000", gapMin: 130 },
      { dir: "out", by: "human", gapMin: 55, type: "document", body: "That works nicely for 40 people. Here's our corporate pack with three options and pricing — have a look and tell me which direction appeals.", payload: { document: { filename: "SpaGreen-Corporate-Wellness-2026.pdf", mime_type: "application/pdf" } } },
    ],
  },
  {
    key: "membership_cancel",
    labels: ["Membership", "Retention"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "I'd like to cancel my membership please", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 16, body: "I can do that, {{first}}. Before I do — you can also pause for up to 3 months once a year, which keeps your rate. Would a pause work better?" },
      { dir: "in", body: "Actually yes, I'm travelling until January", gapMin: 21 },
      { dir: "out", by: "human", gapMin: 4, body: "Paused until 5 January, nothing charged in the meantime, and your two banked treatments carry over. Safe travels!" },
    ],
  },
  {
    key: "voice_note",
    labels: ["General"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "", gapMin: 0, type: "audio", payload: { audio: { mime_type: "audio/ogg", duration_seconds: 23 } } },
      { dir: "out", by: "human", gapMin: 31, body: "Got your voice note, {{first}} — yes, we can do the {{treatment}} and add the scalp massage. That's {{price}} plus $20." },
      { dir: "in", body: "Perfect, book it 🙏", gapMin: 6 },
      { dir: "out", by: "human", gapMin: 3, body: "Booked {{day}} at {{time}} with {{therapist}}." },
    ],
  },
  {
    key: "order_status",
    labels: ["Products", "Order"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "Any update on my order? It said shipped four days ago", gapMin: 0 },
      { dir: "out", by: "automation", gapMin: 1, body: "Your order is with the carrier and due tomorrow. Track it here: spagreen.net/track/8842671" },
      { dir: "in", body: "Thanks. And can I add the clay mask to it?", gapMin: 3 },
      { dir: "out", by: "human", gapMin: 19, body: "It's already out for delivery so I can't add to it — but I've put a Detox Clay Mask aside at the front desk for your {{day}} visit, no shipping." },
      { dir: "in", body: "Even better", gapMin: 5 },
    ],
  },
  {
    key: "first_timer",
    labels: ["Booking", "New guest"],
    outcome: "waiting_on_us",
    turns: [
      { dir: "in", body: "I've never had a massage before and I'm a bit nervous. What would you recommend?", gapMin: 0 },
      { dir: "out", by: "bot", gapMin: 1, body: "That's a great place to start 🌿 Most first-timers choose the 60-minute Swedish ($95) — light to medium pressure, you stay covered throughout and you can stop at any point." },
      { dir: "in", body: "Do I have to undress fully?", gapMin: 8 },
      { dir: "out", by: "bot", gapMin: 1, body: "Only to your comfort level. Plenty of guests keep underwear on, and you're draped with a sheet the whole time — only the area being worked on is uncovered." },
      { dir: "in", body: "Okay that helps. Could someone call me to talk it through before I book?", gapMin: 14 },
    ],
  },
  {
    key: "lost_property",
    labels: ["General"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "I think I left a green scarf in the changing room on {{day}}", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 27, body: "Found it — it's in lost property behind the desk with your name on it. We're open until 8pm today." },
      { dir: "in", body: "Amazing, thank you!", gapMin: 9 },
    ],
  },
  {
    key: "allergy_check",
    labels: ["Consultation"],
    outcome: "resolved",
    turns: [
      { dir: "in", body: "I'm allergic to nut oils — is that a problem for the {{treatment}}?", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 11, body: "Not at all. We'll switch to our grapeseed base, which is nut-free, and I've added the allergy to your file so it's automatic from now on." },
      { dir: "in", body: "Thank you, that's a weight off", gapMin: 4 },
      { dir: "out", by: "human", gapMin: 2, body: "Any time. See you {{day}} at {{time}}." },
    ],
  },
  {
    key: "no_show_followup",
    labels: ["Booking"],
    outcome: "waiting_on_guest",
    turns: [
      { dir: "out", by: "automation", gapMin: 0, type: "template", body: "Hi {{first}}, we missed you at {{time}} on {{day}}. Everything okay? Reply here and we'll find you a new slot — no cancellation fee this time." },
      { dir: "in", body: "So sorry, my son was ill. Can I rebook for next week?", gapMin: 220 },
      { dir: "out", by: "human", gapMin: 38, body: "Of course — no fee, don't worry. I have {{day}} at {{time}} or Saturday morning with {{therapist}}. Which works?" },
    ],
  },
  {
    key: "escalation_refund",
    labels: ["Complaint", "Escalated", "Billing"],
    outcome: "escalated",
    turns: [
      { dir: "in", body: "I've been charged twice for the same {{treatment}} — {{price}} taken on Tuesday and again today.", gapMin: 0 },
      { dir: "out", by: "human", gapMin: 9, body: "I can see both charges, {{first}}. That's our error — the terminal retried after a timeout. I'm raising the refund now." },
      { dir: "in", body: "How long will it take?", gapMin: 6 },
      { dir: "out", by: "human", gapMin: 3, body: "3–5 working days back to the same card. I'll email the confirmation as soon as our payments team releases it this afternoon." },
    ],
  },
]

/** Inbox labels used across the scripts, with their colours. */
export const INBOX_LABELS: { name: string; color: string }[] = [
  { name: "Booking", color: "#0ea5e9" },
  { name: "Pricing", color: "#22c55e" },
  { name: "Sales", color: "#f59e0b" },
  { name: "Products", color: "#8b5cf6" },
  { name: "Consultation", color: "#14b8a6" },
  { name: "Complaint", color: "#ef4444" },
  { name: "Escalated", color: "#b91c1c" },
  { name: "Corporate", color: "#6366f1" },
  { name: "Membership", color: "#eab308" },
  { name: "Retention", color: "#ec4899" },
  { name: "Order", color: "#0891b2" },
  { name: "New guest", color: "#10b981" },
  { name: "Billing", color: "#f97316" },
  { name: "General", color: "#64748b" },
]
