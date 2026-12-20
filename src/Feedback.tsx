import { useEffect, useRef, useState } from "react";
import { track } from "./analytics";
import { WEB3FORMS_ACCESS_KEY } from "./config";

type Status = "idle" | "sending" | "sent" | "error";

interface Props {
  /** Non-identifying context attached to the message (state, city, filing status). Never pay amounts. */
  context: Record<string, string>;
}

export function FeedbackButton({ context }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [includeContext, setIncludeContext] = useState(true);
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    // Close when clicking the backdrop.
    const onClick = (e: MouseEvent) => e.target === d && d.close();
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, []);

  if (!WEB3FORMS_ACCESS_KEY) return null;

  const open = () => {
    if (status === "sent") {
      setMessage("");
      setStatus("idle");
    }
    dialogRef.current?.showModal();
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!message.trim()) return;
    const honeypot = (e.currentTarget.elements.namedItem("botcheck") as HTMLInputElement | null)?.checked;
    if (honeypot) {
      // A bot ticked the hidden trap: pretend it worked and send nothing.
      setStatus("sent");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: "New feedback: Take-Home Pay Calculator",
          from_name: "Take-Home Pay Calculator",
          message: message.trim(),
          ...(email.trim() ? { email: email.trim(), replyto: email.trim() } : {}),
          ...(includeContext ? context : {}),
          page: location.href,
          // Never send a "botcheck" field: Web3Forms treats any value as spam and silently drops it.
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean };
      if (!res.ok || !data.success) throw new Error("send failed");
      setStatus("sent");
      setEmail("");
      track("send_feedback", { with_email: Boolean(email.trim()) });
    } catch {
      setStatus("error");
    }
  };

  return (
    <>
      <button className="btn" type="button" onClick={open}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        Send feedback
      </button>

      <dialog ref={dialogRef} className="dialog" aria-labelledby="feedback-title">
        {status === "sent" ? (
          <div className="dialog-body sent" role="status">
            <div className="sent-check" aria-hidden="true">✓</div>
            <h2 id="feedback-title">Thanks! Your feedback was sent.</h2>
            <p>It goes only to the site owner. Every message is read.</p>
            <button className="btn primary" type="button" onClick={() => dialogRef.current?.close()}>
              Close
            </button>
          </div>
        ) : (
          <form className="dialog-body" onSubmit={submit}>
            <h2 id="feedback-title">Send feedback</h2>
            <p className="dialog-sub">
              Suggestions, a wrong number, a missing city? Your message goes privately to the site owner. It is not
              posted anywhere.
            </p>

            <label className="field">
              <span className="field-label">Your message</span>
              <textarea
                required
                rows={5}
                maxLength={3000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Please add Ohio city taxes…"
              />
            </label>

            <label className="field">
              <span className="field-label">Your email (optional, only if you want a reply)</span>
              <span className="control">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </span>
            </label>

            <label className="check">
              <input type="checkbox" checked={includeContext} onChange={(e) => setIncludeContext(e.target.checked)} />
              <span>
                Include my selected state, city and filing status (never your pay amounts)
              </span>
            </label>

            {/* Spam trap: hidden from people, bots tick it. */}
            <input type="checkbox" name="botcheck" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />

            <p className="dialog-note">Please don't include passwords, SSNs or other sensitive personal details.</p>

            {status === "error" && (
              <p className="dialog-error" role="alert">
                Sorry, that didn't send. Please check your connection and try again.
              </p>
            )}

            <div className="dialog-actions">
              <button className="btn ghost" type="button" onClick={() => dialogRef.current?.close()}>
                Cancel
              </button>
              <button className="btn primary" type="submit" disabled={status === "sending" || !message.trim()}>
                {status === "sending" ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
