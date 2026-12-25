/**
 * Per-provider setup guides — port of SETUP_GUIDES in
 * resources/js/Pages/Admin/Integrations/Edit.jsx. Redirect / webhook URLs are the
 * PORT's real routes (`/api/webhooks/...`, `/api/app/social/oauth/<network>/callback`),
 * not Laravel's. `{APP_URL}` is substituted with the install's URL at render time.
 */

export interface SetupGuideSection {
  heading: string
  note?: string
  steps?: string[]
  permissions?: string[]
  webhookFields?: string[]
  steps2?: string[]
}

export interface SetupGuide {
  title: string
  subtitle?: string
  steps?: string[]
  sections?: SetupGuideSection[]
  link?: string
  linkLabel?: string
  links?: { href: string; label: string }[]
}

export const SETUP_GUIDES: Record<string, SetupGuide> = {
  storage_s3: {
    title: "Amazon S3 Setup",
    steps: [
      "Sign in to the AWS Console at aws.amazon.com.",
      "Go to IAM → Users → Create user with programmatic access.",
      "Attach the AmazonS3FullAccess policy (or a scoped bucket policy).",
      "Copy the Access Key ID and Secret Access Key.",
      "Create an S3 bucket and note the bucket name and region.",
    ],
    link: "https://s3.console.aws.amazon.com",
    linkLabel: "Open AWS Console",
  },
  storage_do: {
    title: "DigitalOcean Spaces Setup",
    steps: [
      "Log in to cloud.digitalocean.com.",
      "Navigate to Spaces → Create a Space, choose a region.",
      "Go to API → Spaces Access Keys → Generate New Key.",
      "Copy the Access Key and Secret.",
      "Enter the Space name and region endpoint.",
    ],
    link: "https://cloud.digitalocean.com/spaces",
    linkLabel: "Open DigitalOcean",
  },
  storage_wasabi: {
    title: "Wasabi Cloud Storage Setup",
    steps: [
      "Sign up or log in at console.wasabisys.com.",
      "Create a new bucket and note its name and region.",
      "Go to Access Keys → Create New Access Key.",
      "Copy the Access Key ID and Secret Access Key.",
    ],
    link: "https://console.wasabisys.com",
    linkLabel: "Open Wasabi Console",
  },
  meta_app: {
    title: "Meta App — Complete Setup Guide",
    subtitle: "Covers WhatsApp Business API · Instagram DMs · Messenger · Facebook Social Posting · Embedded Signup",
    sections: [
      {
        heading: "Step 1 — Create & Configure Your Meta App",
        steps: [
          "Go to developers.facebook.com → \"My Apps\" → \"Create App\".",
          "Select app type: \"Business\" (required for WhatsApp + Messenger).",
          "Fill in app name, contact email, and attach your Business Manager account.",
          "Under Settings → Basic, copy your App ID and App Secret into the fields below.",
          "Set App Domain to your production domain (e.g. yourdomain.com).",
          "Under Settings → Advanced, enable \"Allow API access to App settings\" for system user tokens.",
        ],
      },
      {
        heading: "Step 2 — WhatsApp Business API",
        note: "Required for WhatsApp messaging and Embedded Signup (Connect WhatsApp button).",
        steps: [
          "In your app dashboard, click \"Add Product\" → add WhatsApp.",
          "Go to WhatsApp → Getting Started to see your test WABA and phone number.",
          "In Meta Business Suite → System Users, create a System User with ADMIN role.",
          "Click \"Add Assets\" → assign your WhatsApp Business Account to the system user.",
          "Generate a Permanent Token for the system user with these permissions:",
        ],
        permissions: [
          "whatsapp_business_management",
          "whatsapp_business_messaging",
          "business_management",
        ],
        steps2: [
          "Paste the generated token into the \"System User Access Token\" field below.",
          "For the Webhook: go to WhatsApp → Configuration, set Callback URL to: {APP_URL}/api/webhooks/whatsapp/{VERIFY_TOKEN} (shown in Channel Setup after adding a WABA).",
        ],
      },
      {
        heading: "Step 3 — Embedded Signup (One-Click Connect)",
        note: "Lets your clients connect WhatsApp / Instagram / Messenger with a single button click instead of manual token entry.",
        steps: [
          "Add \"Facebook Login for Business\" product to your app.",
          "Go to Facebook Login for Business → Configurations → Create Configuration.",
          "WhatsApp config: set Permissions to whatsapp_business_management + whatsapp_business_messaging. Copy the config_id → paste into \"Embedded Signup Config ID (WhatsApp)\" below.",
          "Social config (Instagram + Messenger): set the permissions listed below. Copy the config_id → paste into \"Embedded Signup Config ID (Instagram / Messenger)\" below.",
        ],
        permissions: [
          "instagram_basic",
          "instagram_manage_messages",
          "pages_messaging",
          "pages_manage_metadata",
          "pages_read_engagement",
          "pages_show_list",
        ],
        steps2: [
          "Under your app Settings → Basic → App Domains, add your domain.",
          "Under Facebook Login → Settings, add Valid OAuth Redirect URIs: {APP_URL}/app/inbox/setup",
        ],
      },
      {
        heading: "Step 4 — Instagram Business DMs",
        note: "Allows receiving and sending Instagram Direct Messages in the Inbox.",
        steps: [
          "Add \"Messenger\" product to your app (Instagram DMs use the Messenger API).",
          "Go to Messenger → Instagram Settings → enable \"Connected Tools\".",
          "Set the Webhook callback URL to: {APP_URL}/api/webhooks/meta/{VERIFY_TOKEN} (shown in Channel Setup).",
          "Subscribe to these webhook fields:",
        ],
        permissions: [
          "instagram_basic",
          "instagram_manage_messages",
          "pages_manage_metadata",
        ],
        webhookFields: [
          "messages",
          "messaging_postbacks",
          "messaging_optins",
          "message_deliveries",
          "message_reads",
        ],
      },
      {
        heading: "Step 5 — Facebook Messenger DMs",
        note: "Allows receiving and sending Facebook Page messages in the Inbox.",
        steps: [
          "Go to Messenger → Settings in your app dashboard.",
          "Set Webhook callback URL to: {APP_URL}/api/webhooks/meta/{VERIFY_TOKEN}.",
          "Subscribe the webhook to these fields:",
        ],
        permissions: [
          "pages_messaging",
          "pages_manage_metadata",
          "pages_read_engagement",
        ],
        webhookFields: [
          "messages",
          "messaging_postbacks",
          "messaging_optins",
          "message_deliveries",
          "message_reads",
        ],
        steps2: [
          "Pages are subscribed automatically when a client connects via Embedded Signup.",
        ],
      },
      {
        heading: "Step 6 — Facebook & Instagram Social Posting",
        note: "Required only if you use the Social Posting feature to publish posts to Facebook Pages or Instagram.",
        steps: [
          "Add \"Facebook Login\" product to your app.",
          "Go to Facebook Login → Settings and add Valid OAuth Redirect URIs: {APP_URL}/api/app/social/oauth/facebook/callback and {APP_URL}/api/app/social/oauth/instagram/callback",
          "Request the following permissions (some require App Review for Advanced Access):",
        ],
        permissions: [
          "pages_manage_posts",
          "pages_read_engagement",
          "pages_show_list",
          "instagram_basic",
          "instagram_content_publish",
          "public_profile",
          "email",
        ],
        steps2: [
          "Submit your app for App Review for any permissions marked as \"Advanced Access\" (pages_manage_posts, instagram_content_publish).",
          "Add a Privacy Policy URL and Terms of Service URL under Settings → Basic before submitting for review.",
        ],
      },
      {
        heading: "Step 7 — Go Live",
        steps: [
          "Switch your app from Development to Live mode (top toggle in Meta App Dashboard).",
          "In App Review → Permissions, request Advanced Access for any restricted permissions.",
          "Add Privacy Policy URL and Terms of Service URL under Settings → Basic.",
          "Enable the integration using the toggle at the top of this admin page.",
        ],
      },
    ],
    links: [
      { href: "https://developers.facebook.com/apps", label: "Meta App Dashboard" },
      { href: "https://business.facebook.com/settings/system-users", label: "System Users" },
      { href: "https://developers.facebook.com/docs/whatsapp/embedded-signup", label: "Embedded Signup Docs" },
      { href: "https://developers.facebook.com/docs/messenger-platform", label: "Messenger Platform Docs" },
    ],
  },
  oauth_linkedin: {
    title: "LinkedIn OAuth Setup",
    steps: [
      "Go to linkedin.com/developers and sign in.",
      "Click \"Create App\", fill in company and app details.",
      "Under \"Auth\" tab, add redirect URL: {APP_URL}/api/app/social/oauth/linkedin/callback",
      "Copy the Client ID and Client Secret.",
      "Request r_liteprofile and r_emailaddress permissions.",
    ],
    link: "https://www.linkedin.com/developers/apps",
    linkLabel: "Open LinkedIn Developers",
  },
  oauth_twitter: {
    title: "Twitter / X OAuth Setup",
    steps: [
      "Go to developer.twitter.com and apply for a developer account.",
      "Create a new Project and App.",
      "Under \"User authentication settings\", enable OAuth 2.0.",
      "Set the callback URL to: {APP_URL}/api/app/social/oauth/twitter/callback",
      "Copy the Client ID and Client Secret from \"Keys and tokens\" tab.",
    ],
    link: "https://developer.twitter.com/en/portal/apps/new",
    linkLabel: "Open Twitter Developer Portal",
  },
  oauth_youtube: {
    title: "YouTube / Google OAuth Setup",
    steps: [
      "Go to console.cloud.google.com and create or select a project.",
      "Navigate to APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID.",
      "Set the authorized redirect URI to: {APP_URL}/api/app/social/oauth/youtube/callback",
      "Enable the YouTube Data API v3 in APIs & Services → Library.",
      "Copy the Client ID and Client Secret.",
    ],
    link: "https://console.cloud.google.com/apis/credentials",
    linkLabel: "Open Google Cloud Console",
  },
  oauth_shopify: {
    title: "Shopify App (OAuth) Setup",
    subtitle: "Lets merchants connect their Shopify store with one click instead of pasting an API token.",
    steps: [
      "Go to the Shopify Partner dashboard → Apps → Create app → Create app manually.",
      "Open the app → Configuration. Under \"App URL\" put your app URL, and under \"Allowed redirection URL(s)\" add the Callback URL shown above this guide.",
      "For unlisted/custom distribution you do NOT need to submit for App Store review.",
      "Open \"API credentials\" / \"Client credentials\" and copy the API key (Client ID) and API secret key (Client secret) into the fields below.",
      "Request scopes are handled automatically by this app (orders, customers, products, checkouts, fulfillments).",
      "Save, then merchants can connect from E-Commerce → Stores → Connect with Shopify.",
    ],
    link: "https://partners.shopify.com",
    linkLabel: "Open Shopify Partners",
  },
  oauth_bigcommerce: {
    title: "BigCommerce App (OAuth) Setup",
    subtitle: "Lets merchants install your app from their BigCommerce control panel to auto-connect.",
    steps: [
      "Go to the BigCommerce Developer Portal → My Apps → Create an app.",
      "Under \"Technical\", set the Auth Callback URL to the Callback URL shown above this guide. Load/Uninstall callbacks can point to the same host.",
      "Enable OAuth scopes: Orders, Customers (read), Products, Information & Settings (read), Carts (read), Webhooks (manage).",
      "Copy the Client ID and Client Secret into the fields below.",
      "Keep the app in Draft for unlisted use — no marketplace review needed; install it from your store's control panel under Apps → My Apps.",
    ],
    link: "https://devtools.bigcommerce.com/my/apps",
    linkLabel: "Open BigCommerce Dev Portal",
  },
  oauth_tiktok: {
    title: "TikTok OAuth Setup",
    steps: [
      "Go to developers.tiktok.com and sign in.",
      "Create an app under \"Manage apps\".",
      "Add the callback URL: {APP_URL}/api/app/social/oauth/tiktok/callback",
      "Request the user.info.basic scope.",
      "Copy the Client Key and Client Secret.",
    ],
    link: "https://developers.tiktok.com",
    linkLabel: "Open TikTok Developers",
  },
  llm_openai_default: {
    title: "OpenAI API Setup",
    steps: [
      "Sign up or log in at platform.openai.com.",
      "Go to API Keys → Create new secret key.",
      "Copy the key immediately — it won't be shown again.",
      "Add billing details under Settings → Billing.",
    ],
    link: "https://platform.openai.com/api-keys",
    linkLabel: "Open OpenAI Platform",
  },
  llm_anthropic_default: {
    title: "Anthropic Claude API Setup",
    steps: [
      "Sign up or log in at console.anthropic.com.",
      "Go to Account Settings → API Keys → Create Key.",
      "Copy the key — shown only once.",
      "Add a credit card under Billing to activate the API.",
    ],
    link: "https://console.anthropic.com/keys",
    linkLabel: "Open Anthropic Console",
  },
  llm_gemini_default: {
    title: "Google Gemini API Setup",
    steps: [
      "Go to aistudio.google.com and sign in with a Google account.",
      "Click \"Get API key\" → \"Create API key in new project\".",
      "Copy the generated API key.",
    ],
    link: "https://aistudio.google.com/app/apikey",
    linkLabel: "Open Google AI Studio",
  },
  google_places: {
    title: "Google Places API Setup",
    steps: [
      "Go to console.cloud.google.com and create or select a project.",
      "Navigate to APIs & Services → Library → search \"Places API\" → Enable.",
      "Go to APIs & Services → Credentials → Create Credentials → API Key.",
      "Optionally restrict the key to Places API only for security.",
    ],
    link: "https://console.cloud.google.com/apis/library/places-backend.googleapis.com",
    linkLabel: "Open Google Cloud Console",
  },
  qdrant: {
    title: "Qdrant Vector Store Setup",
    steps: [
      "Option A — Qdrant Cloud: Sign up at cloud.qdrant.io, create a cluster, copy the cluster URL and API key.",
      "Option B — Self-hosted: Run with Docker: docker run -p 6333:6333 qdrant/qdrant",
      "For self-hosted, the URL is typically http://localhost:6333 (no API key needed).",
      "Paste the URL and API key (if applicable) into the credentials form.",
    ],
    link: "https://cloud.qdrant.io",
    linkLabel: "Open Qdrant Cloud",
  },
}

SETUP_GUIDES.google_workspace = {
  title: "Google Workspace Setup",
  subtitle: "Powers the Google Sheets, Docs, Forms, Calendar and Meet automation nodes.",
  steps: [
    "Go to console.cloud.google.com and create or select a project.",
    "Enable the Google Sheets, Docs, Drive, Calendar and Forms APIs under APIs & Services → Library.",
    "Go to APIs & Services → Credentials → Create Credentials → OAuth client ID (Web application).",
    "Add https://developers.google.com/oauthplayground as an authorized redirect URI.",
    "In the OAuth Playground, use your own client id/secret, authorize the Sheets, Docs, Drive, Calendar and Forms scopes with offline access, and exchange the code for a refresh token.",
    "Paste the Client ID, Client Secret and Refresh Token below, then run Test connection.",
  ],
  link: "https://console.cloud.google.com/apis/credentials",
  linkLabel: "Open Google Cloud Console",
}

export function setupGuide(canonicalProvider: string): SetupGuide | undefined {
  return SETUP_GUIDES[canonicalProvider]
}
