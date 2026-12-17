import Link from "next/link";
import { Logo } from "@/components/Logo";
import { AuthCta } from "@/components/AuthCta";
import { LockIcon, PrivacyNote } from "@/components/Privacy";
import { PublicTools } from "@/components/PublicTools";
import { HowItWorks } from "@/components/HowItWorks";
import { SITE } from "@/lib/site";

function Tick({ children }: { children: React.ReactNode }) {
  return (
    <li>
      <span className="p-tick" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1F6B45" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      {children}
    </li>
  );
}

function TrustIcon({ d, privacy = false }: { d: React.ReactNode; privacy?: boolean }) {
  return (
    <span className={privacy ? "tr-ic is-priv" : "tr-ic"} aria-hidden="true">
      <svg viewBox="0 0 24 24">{d}</svg>
    </span>
  );
}

const check = <path d="M4 12.5l5 5L20 6.5" />;

export default function PublicPage() {
  const ownerBits = [
    SITE.ownerName && <>Built by <strong>{SITE.ownerName}</strong>{SITE.ownerCity && <>, a developer in {SITE.ownerCity}</>}.</>,
    SITE.contactEmail && <> Questions? <a href={`mailto:${SITE.contactEmail}`} style={{ color: "#FFFFFF" }}>{SITE.contactEmail}</a></>,
  ];
  return (
    <div className="p-root">
      <div className="p-wrap">
        <header className="p-head">
          <Link href="/" className="p-brand" aria-label="LendLoop home">
            <Logo />
            <span className="p-h" style={{ fontSize: 23 }}>LendLoop</span>
          </Link>
          <nav className="p-nav" aria-label="Page">
            <a className="p-nl" href="#p-how">How it works</a>
            <a className="p-nl" href="#p-trust">Safety</a>
            <a className="p-nl" href="#p-about">About</a>
            <AuthCta variant="line" compact />
          </nav>
        </header>

        <main>
          <section className="p-hero" aria-labelledby="p-h1">
            <div>
              <h1 id="p-h1" className="p-h p-h1">Borrow what you need. Lend what you don&apos;t.</h1>
              <p className="p-lede">Free tool sharing with neighbors near you.</p>
              <div className="p-ctas">
                <AuthCta />
                <a href="#p-how" className="p-link">See how it works</a>
              </div>
              <ul className="p-ticks">
                <Tick>You approve every request for your tools</Tick>
                <Tick>Your pickup details stay private until you say yes</Tick>
                <Tick>Free. No fees, no ads</Tick>
              </ul>
            </div>
            <div className="p-photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- LCP image, pre-sized WebP */}
              <img
                src="/images/hero-ladder.webp"
                width={1000}
                height={1000}
                fetchPriority="high"
                alt="A man carries a step ladder out of a red wooden house while his neighbor holds the door open"
              />
              <div className="p-float" aria-hidden="true">
                <span className="p-check">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1F6B45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
                <span>
                  <strong>Request approved</strong>
                  <span>6 ft step ladder, Sat to Sun</span>
                </span>
              </div>
            </div>
          </section>

          <PublicTools />
          <HowItWorks />

          <section id="p-trust" className="p-sec" aria-labelledby="p-trust-h">
            <h2 id="p-trust-h" className="p-h p-h2">Why you can trust it</h2>
            <p className="p-kicker">Lending to someone you haven&apos;t met takes trust. These are the safeguards built into every loan.</p>
            <div className="tr-grid">
              <ul className="tr-list">
                <li>
                  <TrustIcon d={check} />
                  <div><h3 className="p-h">You say yes or no</h3><p>Nothing leaves your house without your approval. You can decline any request, and you don&apos;t have to give a reason.</p></div>
                </li>
                <li>
                  <TrustIcon d={<><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" /></>} />
                  <div><h3 className="p-h">See who&apos;s asking</h3><p>Every request shows when the borrower joined and how many loans they&apos;ve returned on time. The count comes from real loans, so it can&apos;t be faked.</p></div>
                </li>
                <li>
                  <TrustIcon privacy d={<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>} />
                  <div><h3 className="p-h">Your pickup details stay private</h3><p>Before you approve, borrowers only see your rough area. Your pickup details are shared with the one person you said yes to.</p></div>
                </li>
                <li>
                  <TrustIcon d={<><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>} />
                  <div><h3 className="p-h">Reminders do the chasing</h3><p>If a tool is late, the borrower gets a reminder every day until it&apos;s back. You never have to send the awkward message.</p></div>
                </li>
                <li>
                  <TrustIcon d={<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" />} />
                  <div><h3 className="p-h">Trusted Lender badges are earned</h3><p>A LendLoop admin gives the badge to lenders with a record of good loans. It can&apos;t be bought.</p></div>
                </li>
              </ul>

              <div className="rq" role="img" aria-label="Example of a request a lender receives: Maya, member since March 2026, 6 loans all returned on time, asks for the 6 ft step ladder from Saturday to Sunday. Pickup details are shared only after approval.">
                <p className="rq-label">Incoming request <span className="rq-pill">Waiting for you</span></p>
                <div className="rq-who">
                  <span className="rq-av" aria-hidden="true">M</span>
                  <div><div className="rq-name">Maya</div><div className="rq-sub">Member since March 2026</div></div>
                </div>
                <ul className="rq-facts" aria-hidden="true">
                  <li><svg viewBox="0 0 24 24">{check}</svg>6 loans, all on time</li>
                  <li><svg viewBox="0 0 24 24">{check}</svg>No open reports</li>
                </ul>
                <div className="rq-box" aria-hidden="true">
                  <div className="rq-row"><b>Tool</b><span>6 ft step ladder</span></div>
                  <div className="rq-row"><b>Dates</b><span>Sat to Sun (2 days)</span></div>
                  <div className="rq-row"><b>Area</b><span>Near Elm Park</span></div>
                </div>
                <p className="rq-msg" aria-hidden="true">&ldquo;Painting the hallway this weekend. I&apos;ll bring it back Sunday evening.&rdquo;</p>
                <PrivacyNote>Maya sees your pickup details only if you approve.</PrivacyNote>
                <div className="rq-act" aria-hidden="true"><span className="p-btn p-btn-line">Decline</span><span className="p-btn p-btn-solid">Approve</span></div>
                <p className="rq-cap">This is what a lender sees. Sample data.</p>
              </div>
            </div>
          </section>

          <section id="p-breaks" className="p-sec" aria-labelledby="p-breaks-h">
            <h2 id="p-breaks-h" className="p-h p-h2">What if something breaks?</h2>
            <p className="p-kicker">It&apos;s rare, but it happens. Here&apos;s how it&apos;s handled.</p>
            <div className="br-card">
              <div className="br-cols">
                <div className="br-col"><span className="br-when">Before</span><h3 className="p-h">Check it together</h3><p>Each listing says what condition the tool is in and what comes with it. Look it over together at pickup.</p></div>
                <div className="br-col"><span className="br-when">If it happens</span><h3 className="p-h">Tell the lender right away</h3><p>Report it on the loan, so it&apos;s on the record. Most neighbors agree on a repair or a replacement.</p></div>
                <div className="br-col"><span className="br-when">If you can&apos;t agree</span><h3 className="p-h">Ask for help</h3><p>A LendLoop admin looks at the loan&apos;s history and helps you settle it fairly.</p></div>
              </div>
              <p className="br-note" style={{ margin: 0 }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9.5 17h-19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>
                <span><strong>LendLoop doesn&apos;t insure tools.</strong> Only lend what you&apos;d be happy to lend a friend, and note anything that needs care in the listing.</span>
              </p>
            </div>
          </section>

          <section id="p-rules" className="p-sec" aria-labelledby="p-rules-h">
            <h2 id="p-rules-h" className="p-h p-h2">House rules</h2>
            <p className="p-kicker">Six rules everyone agrees to when they join.</p>
            <ol className="hr-list">
              <li><div><strong>Bring it back on time</strong><span>Clean, and in the condition you got it.</span></div></li>
              <li><div><strong>Running late? Ask first</strong><span>Talk to the lender before the due date, not after.</span></div></li>
              <li><div><strong>Report damage straight away</strong><span>No surprises at the return.</span></div></li>
              <li><div><strong>Only lend what&apos;s yours and safe</strong><span>Working tools, with any guards and manuals included.</span></div></li>
              <li><div><strong>No money changes hands</strong><span>LendLoop is for free lending between neighbors. No rentals.</span></div></li>
              <li><div><strong>Be kind</strong><span>A &ldquo;no&rdquo; is fine. Nobody needs to explain.</span></div></li>
            </ol>
            <p className="hr-foot">Admins can remove listings that break these rules.</p>
          </section>

          <section id="p-about" className="ab" aria-labelledby="p-about-h">
            <div>
              <h2 id="p-about-h" className="p-h p-h2">About LendLoop</h2>
              <p>Most of us own tools we use a few times a year, while the neighbor two doors down is about to buy the same one. LendLoop makes lending them simple: list a tool, say yes to the requests you&apos;re happy with, and let the reminders take care of the rest.</p>
              <p>It&apos;s built to be easy for everyone: big text, clear buttons, and no app to install.</p>
              <div className="ab-cta"><AuthCta variant="white" /></div>
            </div>
            <div className="ab-facts">
              {(SITE.ownerName || SITE.contactEmail) && (
                <div><h3 className="p-h">Who&apos;s behind it</h3><p>{ownerBits}</p></div>
              )}
              <div><h3 className="p-h ab-lock"><LockIcon />What we keep</h3><p>Sign-in is handled by Clerk. LendLoop itself stores only your first name, your tools and your loans. Pickup details go only to a borrower you approve. We never sell your data or show ads.</p></div>
              <div><h3 className="p-h">Why it&apos;s free</h3><p>LendLoop is a community project, not a rental business. It&apos;s currently a demo, so the listings you see are sample data.</p></div>
            </div>
          </section>
        </main>

        <footer className="p-foot">
          LendLoop is a take-home demo. Names and listings are sample data. Hero photo: licensed stock (Freepik); the people shown are models. Postal-area data: <a className="p-link" href="https://www.geonames.org/">GeoNames</a> (CC BY 4.0), including Royal Mail data © Royal Mail copyright and database right.
        </footer>
      </div>
    </div>
  );
}
