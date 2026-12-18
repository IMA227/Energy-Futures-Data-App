"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { topics, destination } from "./examples";

export default function Guide() {
  const [topic, setTopic] = useState(topics[0]);
  const [index, setIndex] = useState(0);
  const example = topic.examples[index];
  const image = "/guide/" + example.id + ".svg";

  function chooseTopic(next: typeof topic) {
    if (topic === next) return;
    setTopic(next);
    setIndex(0);
  }

  return (
    <>
      <div className="guide-picker" role="group" aria-label="Guide topics">
        {topics.map(item => (
          <button key={item.name} type="button" aria-pressed={topic === item}
            aria-controls="guide-panel" onClick={() => chooseTopic(item)}>
            {item.name}
          </button>
        ))}
      </div>
      <label className="guide-mobile">
        Guide topic
        <select value={topic.name} onChange={event => chooseTopic(topics[event.target.selectedIndex])}>
          {topics.map(item => <option key={item.name}>{item.name}</option>)}
        </select>
      </label>
      <section id="guide-panel" className="guide-panel" aria-labelledby="guide-title">
        <h2 id="guide-title">{topic.title}</h2>
        {topic.examples.length > 1 && (
          <div className="guide-switch">
            <p className="eyebrow">Compare screenshots</p>
            <div role="group" aria-label="Compare screenshots">
              {topic.examples.map((item, i) => (
                <button key={item.id} type="button" aria-pressed={index === i}
                  aria-controls="guide-figure guide-instructions" onClick={() => setIndex(i)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <figure id="guide-figure">
          <a href={image} target="_blank" rel="noopener" aria-label={"Enlarge screenshot of " + example.label + " in a new tab"}>
            <Image key={example.id} src={image} alt={topic.name + " · " + example.label + ". " + example.effect}
              width={892} height={622} unoptimized loading="eager" />
            <span>Enlarge screenshot ↗</span>
          </a>
        </figure>
        <div className="guide-notes" id="guide-instructions" aria-live="polite" aria-atomic="true">
          <ol>
            <li><span aria-hidden="true">1</span>{example.action}</li>
            <li><span aria-hidden="true">2</span>{example.effect}</li>
          </ol>
          <Link href={destination(topic, example)} prefetch={false}>Open in the app →</Link>
        </div>
      </section>
    </>
  );
}
