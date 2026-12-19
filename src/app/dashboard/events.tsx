"use client";

import { useState } from "react";
import { CalendarDays, Check, Clock3, MapPin } from "lucide-react";

const events = [
  {
    id: "welcome-workshop",
    title: "Creative Campus Workshop",
    date: "16 January 2027",
    time: "9:00 AM – 12:00 PM",
    location: "Student Activity Centre",
    description:
      "Meet campus clubs and try hands-on creative activities with other students.",
  },
  {
    id: "culture-night",
    title: "Inter-Club Cultural Night",
    date: "6 February 2027",
    time: "5:30 PM – 8:30 PM",
    location: "Main Auditorium",
    description:
      "An evening of performances, food and traditions shared by campus clubs.",
  },
  {
    id: "tech-showcase",
    title: "Student Tech Showcase",
    date: "20 March 2027",
    time: "10:00 AM – 2:00 PM",
    location: "Innovation Hub",
    description:
      "Explore student projects, demonstrations and ideas from technology clubs.",
  },
];

export default function Events() {
  const [registeredEvents, setRegisteredEvents] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  function toggleRegistration(id: string, title: string) {
    const isRegistered = registeredEvents.includes(id);
    setRegisteredEvents((current) =>
      isRegistered
        ? current.filter((eventId) => eventId !== id)
        : [...current, id],
    );
    setMessage(
      isRegistered
        ? `Your registration for ${title} was canceled.`
        : `You’re registered for ${title}.`,
    );
  }

  return (
    <section className="tile" aria-labelledby="upcoming-events-title">
      <div className="dashTitle">
        <div>
          <h1 id="upcoming-events-title">Upcoming events</h1>
          <p>
            Sample campus events. Registration is a demo and is not submitted.
          </p>
        </div>
      </div>
      {message && (
        <p className="eventMessage" role="status">
          {message}
        </p>
      )}
      <ul className="eventList">
        {events.map((event) => {
          const isRegistered = registeredEvents.includes(event.id);
          return (
            <li className="eventItem" key={event.id}>
              <div className="eventDetails">
                <h2>{event.title}</h2>
                <p>{event.description}</p>
                <div className="eventMeta">
                  <span>
                    <CalendarDays size={17} />
                    {event.date}
                  </span>
                  <span>
                    <Clock3 size={17} />
                    {event.time}
                  </span>
                  <span>
                    <MapPin size={17} />
                    {event.location}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="pill eventRegistration"
                aria-label={
                  isRegistered
                    ? `Cancel registration for ${event.title}`
                    : `Register for ${event.title}`
                }
                aria-pressed={isRegistered}
                onClick={() => toggleRegistration(event.id, event.title)}
              >
                {isRegistered ? (
                  <>
                    <Check size={18} />
                    Registered
                  </>
                ) : (
                  "Register"
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
