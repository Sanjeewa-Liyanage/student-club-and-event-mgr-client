import Image from "next/image";
import { Compass, Users, CalendarDays, ArrowRight } from "lucide-react";
import { Brand } from "./brand";
import { authorize } from "@/lib/access";
import { read } from "@/lib/session";
import { SessionAction } from "./session-action";
const steps = [
  [
    Compass,
    "Discover clubs",
    "Explore campus groups that share your interests, from music to robotics.",
  ],
  [
    Users,
    "Join activities",
    "Meet fellow students at workshops, practice sessions and club socials.",
  ],
  [
    CalendarDays,
    "Track events",
    "Keep upcoming events in one place so you know when and where to show up.",
  ],
] as const;
export default async function Home() {
  const status = (await authorize("account")).status;
  const signed = status === 200;
  const label = "Open dashboard";
  return (
    <>
      <header>
        <nav>
          <Brand />
          <a href="#how">How it works</a>
          {!signed && <a href="/login">Sign in</a>}
          <a className="pill" href={signed ? "/dashboard" : "/register"}>
            {signed ? label : "Create account"}
          </a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1>
              Find your
              <br />
              <em>people</em> on
              <br />
              campus.
            </h1>
            <p>
              Discover student clubs, join activities, and keep up with campus
              events all in one place.
            </p>
            <a
              className="pill coral"
              href={signed ? "/dashboard" : "/register"}
            >
              {signed ? label : "Create a student account"}{" "}
              <ArrowRight size={20} />
            </a>
            {status === 401 && (await read("refresh")) && (
              <SessionAction action="refresh" />
            )}
            {status !== 401 && !signed && (
              <SessionAction action="retry" status={status} />
            )}
          </div>
          <Image
            src="/campus.png"
            width={1400}
            height={1122}
            preload
            alt="Students sharing music, photography and coding on the campus lawn"
          />
        </section>
        <section id="how">
          <h2>How it works</h2>
          <div className="steps">
            {steps.map(([Icon, title, copy]) => (
              <article key={title}>
                <Icon size={56} />
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
