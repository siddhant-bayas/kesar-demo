import Mascot from "./Mascot";
import "./legal.css";
export const legalVersion = "2026-11-30";
const pages: Record<string, { title: string; sections: [string, string][] }> = {
  privacy: {
    title: "Privacy policy",
    sections: [
      [
        "Who runs Kesar",
        "Kesar is operated by Mandrin (mandrin.space). For privacy requests, corrections, complaints or account deletion, contact mail.mandrin@gmail.com. Include your account email and request; never send your password.",
      ],
      [
        "Information we use",
        "We store sign-in details, your declared date of birth, profile and interests, posts, stories, messages, uploaded files, event reservations, check-ins, reports and notification preferences. These support account access, personalised discovery, conversations, safety and event organisation. Your precise device location is used only when you request Nearby, to centre the map and calculate distances; Kesar does not save that location.",
      ],
      [
        "Who sees your activity",
        "Opted-in People profiles can be discovered by adult members. Existing mutual connections may retain profile access when you hide discovery. Event attendees can see attendee names and group messages. Direct conversations are restricted to their participants through database access rules; they are not end-to-end encrypted. Event hosts can see reservation and submitted UPI-reference information. Checked-in attendees can access the event gallery. Shared content can be copied by its audience.",
      ],
      [
        "AI and service providers",
        "Supabase provides authentication, database, storage and backend services. GitHub Pages hosts the web app. Ask Kesar sends your question, relevant event information and, in a private AI conversation, your interests and saved-event identifiers to the configured AI provider, currently NVIDIA NIM. Shared @kesar mentions omit your private interests and saved events. Shared answers are visible to the conversation or comment audience. Do not include confidential or sensitive information in AI prompts. OpenStreetMap receives map-tile requests when you use maps. Google Fonts and Unsplash receive requests when remote fonts or sample images load. Provider processing may take place outside India under their own terms.",
      ],
      [
        "Storage and retention",
        "Account and activity records remain while needed to provide the service. Sign-in sessions and preferences are stored on your device. Private image bytes are cached on the device with a 24-hour expiry and a 64 MB limit; access is periodically rechecked online. Signing out clears the account cache, and Settings lets you clear it manually. Expired bytes are removed when cache maintenance next runs. Ask Kesar conversations are saved in the browser tab session. You can remove your own posts, stories and gallery uploads where offered. Deleting your People profile removes that profile and associated People connections, but does not delete your sign-in account, event history or every activity record. For a full account deletion, data access or correction request, email us. Some records may need to be retained for security, disputes or legal obligations; backups and provider logs may persist under their retention rules.",
      ],
      [
        "Your controls",
        "Use Settings to change your profile, discovery visibility, blocked members and notifications. Location, file access and notifications are optional device permissions. You can revoke them in device or browser settings. Request access, correction, erasure or raise a privacy complaint by email. Identity verification may be needed to protect your account.",
      ],
      [
        "Age and safety",
        "Kesar is not for children under 13. Accounts declaring ages 13–17 are restricted to curated sample-event browsing; live social features are for adults. Age is self-reported, not identity-verified. We do not represent this gate as verified parental consent. Report harmful content in the app and contact us for urgent safety concerns.",
      ],
      [
        "Updates",
        "This policy describes the current prototype. We will update this page when practices change. Last updated " +
          legalVersion +
          ".",
      ],
    ],
  },
  terms: {
    title: "Terms of use",
    sections: [
      [
        "About the service",
        "Mandrin operates Kesar, an events and connection service. Contact mail.mandrin@gmail.com. These terms apply to your use of the app. The service is a hackathon prototype and some listings, posts and profiles are explicitly marked as fictional or sample. Sample listings are not promises of real events.",
      ],
      [
        "Your account",
        "Use accurate information, protect your account and respect others. Under-13 users must not use Kesar. Ages 13–17 have curated sample browsing only. Adult social features require an adult account. Do not impersonate others or bypass safety controls.",
      ],
      [
        "Events and payments",
        "Hosts are responsible for event accuracy, permissions, safety arrangements, admission and fulfilment. Check date, location, accessibility and host information before attending. A reservation is subject to capacity and host rules. UPI payments are sent to the host using your payment app; Kesar does not hold funds or provide an escrow service. A submitted payment reference does not prove payment or guarantee admission. Read the cancellation and refund policy before paying.",
      ],
      [
        "Content and connections",
        "Only upload content you have the right to share. Ask permission before posting identifiable photos of others. You keep ownership of your content and allow Kesar to store and display it to the audience you choose to operate the service. Do not harass, exploit, threaten, discriminate, share illegal content or send unwanted solicitations. We may restrict accounts or remove content for safety and policy violations.",
      ],
      [
        "AI assistance",
        "AI answers may be incomplete or wrong. Verify event facts with the host. AI recommendations are not professional advice or a safety guarantee. Invitations prepared by AI require review and a deliberate send action; an invitation does not reserve a seat for the recipient.",
      ],
      [
        "Complaints and disputes",
        "Use Report for harmful content and email mail.mandrin@gmail.com for privacy, safety, payment or account complaints. Include the event or content link and relevant evidence without sensitive payment credentials. For immediate danger contact local emergency services. These terms do not remove rights you have under applicable law.",
      ],
    ],
  },
  community: {
    title: "Community guidelines",
    sections: [
      [
        "Be welcome, be respectful",
        "Respect consent and boundaries. No harassment, hate, threats, sexual exploitation, grooming or discriminatory treatment. Do not pressure anyone to connect, respond, share personal information or meet.",
      ],
      [
        "Keep plans trustworthy",
        "Do not impersonate people, post scams, manipulate payment references or publish misleading event details. Mark sample activities clearly. Hosts must explain costs, eligibility and accessibility accurately.",
      ],
      [
        "Share with permission",
        "Do not publish private conversations, addresses or identifiable images without permission. Share only content you own or are allowed to use. Do not share intimate imagery, sexual content involving minors or illegal material.",
      ],
      [
        "Report and block",
        "Use the flag on an event, profile or post to send a private report with a reason. You can block members in privacy controls. For issues involving chat messages, include the context in a profile report. Report reviews are handled by Mandrin; email mail.mandrin@gmail.com to follow up.",
      ],
    ],
  },
  refunds: {
    title: "Cancellations & refunds",
    sections: [
      [
        "Before you pay",
        "Read the event details and confirm the host’s cancellation, rescheduling and refund terms before making a UPI payment. If terms are missing, ask the host before paying. Sample listings do not require real payments.",
      ],
      [
        "Who processes refunds",
        "Payments go directly to the event host. Kesar does not automatically charge or refund payments. For cancellation, duplicate payments, incorrect amounts or a cancelled event, contact the host through the event conversation and provide your transaction reference. Never share your UPI PIN or OTP.",
      ],
      [
        "Raise a dispute",
        "If a host is unresponsive or you suspect fraud, report the event and email mail.mandrin@gmail.com with the event link and transaction reference. You can also use your UPI app or bank’s dispute process. Kesar cannot guarantee recovery or a refund timeframe; your statutory rights remain unaffected.",
      ],
    ],
  },
};
export function LegalLinks() {
  return (
    <nav className="legal-links" aria-label="Policies">
      {Object.entries(pages).map(([key, page]) => (
        <a key={key} href={"#legal/" + key}>
          {page.title}
        </a>
      ))}
    </nav>
  );
}
export default function Legal({
  page,
  back,
}: {
  page: string;
  back: () => void;
}) {
  const doc = pages[page] ?? pages.privacy;
  return (
    <main className="legal-page">
      <button className="soft" onClick={back}>
        ← Back to Kesar
      </button>
      <header>
        <Mascot size={64} />
        <p>Mandrin · Kesar</p>
        <h1>{doc.title}</h1>
        <small>Updated {legalVersion}</small>
      </header>
      {doc.sections.map(([title, body]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{body}</p>
        </section>
      ))}
      <p>
        Contact:{" "}
        <a href="mailto:mail.mandrin@gmail.com">mail.mandrin@gmail.com</a> ·{" "}
        <a
          href="https://mandrin.space"
          target="_blank"
          rel="noopener noreferrer"
        >
          mandrin.space
        </a>
      </p>
      <LegalLinks />
    </main>
  );
}
