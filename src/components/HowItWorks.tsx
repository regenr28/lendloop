"use client";

import { useEffect, useRef, useState } from "react";

/** Four steps that light up in order, with a line and arrow running between them. Starts when scrolled into view. */
export function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer.current);
    };
  }, []);

  const replay = () => {
    clearTimeout(timer.current);
    setOn(false);
    timer.current = setTimeout(() => setOn(true), 80);
  };

  return (
    <section id="p-how" ref={ref} className="p-steps" aria-labelledby="p-how-h" style={{ scrollMarginTop: 24 }}>
      <h2 id="p-how-h" className="p-h p-h2">
        How borrowing works
      </h2>
      <ol className={on ? "sq-on" : "sq-off"}>
        <li className="p-step">
          <span className="p-num p-n1" aria-hidden="true">1</span>
          <span className="p-seg" aria-hidden="true"><i className="p-g1" /></span>
          <div><h3 className="p-h">Find a tool</h3><p>See what neighbors near you are lending.</p></div>
        </li>
        <li className="p-step">
          <span className="p-num p-n2" aria-hidden="true">2</span>
          <span className="p-seg" aria-hidden="true"><i className="p-g2" /></span>
          <div><h3 className="p-h">Ask for your dates</h3><p>Pick the days. The lender gets a message.</p></div>
        </li>
        <li className="p-step">
          <span className="p-num p-n3" aria-hidden="true">3</span>
          <span className="p-seg" aria-hidden="true"><i className="p-g3" /></span>
          <div><h3 className="p-h">Get a yes, pick it up</h3><p>You agree on the handover together.</p></div>
        </li>
        <li className="p-step">
          <span className="p-num p-n4" aria-hidden="true">4</span>
          <div><h3 className="p-h">Give it back</h3><p>We remind you if it&apos;s overdue.</p></div>
        </li>
      </ol>
      <div className="p-steps-foot">
        <p>Your pickup details are only shared after a lender says yes.</p>
        <button type="button" className="p-btn p-btn-line p-replay" onClick={replay}>
          Play again
        </button>
      </div>
    </section>
  );
}
