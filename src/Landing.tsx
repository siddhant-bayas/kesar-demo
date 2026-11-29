import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Download,
  MapPin,
  Sparkles,
  MessagesSquare,
  Compass,
} from "lucide-react";
import Mascot from "./Mascot";
import "./landing.css";

const plans = [
  {
    id: "sketch",
    title: "The slow sketch walk",
    place: "Aga Khan Palace gardens",
    cover: 1,
    tag: "Outdoors",
    alt: "People drawing together in a leafy garden",
  },
  {
    id: "clay",
    title: "Clay & conversations",
    place: "Kala Studio, Koregaon Park",
    cover: 0,
    tag: "Pottery",
    alt: "A shared pottery session",
  },
  {
    id: "coffee",
    title: "Coffee & paperbacks",
    place: "Brew House, Viman Nagar",
    cover: 2,
    tag: "Book club",
    alt: "Books and coffee on a café table",
  },
  {
    id: "vinyl",
    title: "Side B listening club",
    place: "Camp Record Room",
    cover: 3,
    tag: "Music",
    alt: "A record listening session",
  },
];
const apk =
  "https://github.com/siddhant-bayas/kesar-events-demo/releases/download/event-day-demo/Kesar-Android.apk";

export default function Landing() {
  const [selected, select] = useState(0);
  const plan = plans[selected];
  return (
    <main className="ks-welcome">
      <header className="ks-head ks-wrap">
        <span className="ks-logo">
          <Mascot size={43} />
          kesar<span>.</span>
        </span>
        <nav aria-label="Get Kesar">
          <a className="ks-download" href={apk}>
            <Download size={16} /> Android APK
          </a>
          <a className="ks-login" href="#account">
            Sign in <ArrowUpRight size={16} />
          </a>
        </nav>
      </header>
      <section className="ks-poster">
        <div className="ks-hero ks-wrap">
          <div className="ks-intro">
            <span className="ks-location">
              <MapPin size={16} /> Pune, India
            </span>
            <h1>
              Life is
              <br />
              <em>multiplayer.</em>
            </h1>
            <p>
              A sketchbook, a shared table, a song on repeat. Find small events
              in Pune and meet people who love what you love.
            </p>
            <a className="ks-primary" href="#events">
              Find my next plan <ArrowRight size={20} />
            </a>
          </div>
          <div className="ks-deck">
            <div className="ks-print">
              <div className="ks-snapshot">
                <img
                  key={plan.id}
                  src={
                    import.meta.env.BASE_URL +
                    "events/event-" +
                    plan.cover +
                    ".webp"
                  }
                  alt={plan.alt}
                />
                <span className="ks-sticker">
                  <Mascot size={74} />
                </span>
              </div>
              <div className="ks-caption" aria-live="polite">
                <div>
                  <small>Event preview</small>
                  <h2>{plan.title}</h2>
                  <span>
                    <MapPin size={14} />
                    {plan.place}
                  </span>
                </div>
                <a
                  href={"#events/" + plan.id}
                  aria-label={"Explore " + plan.title}
                >
                  <ArrowUpRight />
                </a>
              </div>
            </div>
            <div className="ks-tabs" aria-label="Preview an event">
              {plans.map((p, i) => (
                <button
                  key={p.id}
                  aria-pressed={i === selected}
                  onClick={() => select(i)}
                >
                  {p.tag}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="ks-guide ks-wrap">
        <h2>From “what’s on?” to “see you there.”</h2>
        <div className="ks-links">
          {[
            {
              icon: Compass,
              title: "Explore the city",
              copy: "Find a study table, a listening club, or a walk around the corner.",
              href: "#events",
            },
            {
              icon: Sparkles,
              title: "Ask Kesar",
              copy: "Tell Kesar what you’re in the mood for and get a plan that fits.",
              href: "#ask",
            },
            {
              icon: MessagesSquare,
              title: "Meet your people",
              copy: "Say hi in the event chat and keep in touch after you meet.",
              href: "#people",
            },
          ].map(({ icon: Icon, title, copy, href }) => (
            <a key={href} href={href}>
              <Icon size={26} />
              <h3>
                {title} <ArrowUpRight size={18} />
              </h3>
              <p>{copy}</p>
            </a>
          ))}
        </div>
      </section>
      <footer className="ks-foot ks-wrap">
        <strong>Kesar by Mandrin</strong>
        <a href="#legal/privacy">Privacy</a>
        <a href="#legal/terms">Terms</a>
      </footer>
    </main>
  );
}
