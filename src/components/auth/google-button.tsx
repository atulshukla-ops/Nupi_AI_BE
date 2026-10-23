"use client";
/**
 * Real "Continue with Google". Our own styled button opens the Google popup
 * through Google Identity Services' OAuth token client; the access token it
 * returns is verified by /api/auth/google (audience, expiry, verified email)
 * which then signs the person in.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GoogleG } from "./google-dialog";

interface TokenResponse { access_token?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (o: {
            client_id: string; scope: string; prompt?: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }) => TokenClient;
        };
      };
    };
  }
}

interface Props {
  /** Team picked on the page; sent with the token so a new person is created in the right team. */
  type: string;
  onCredential: (accessToken: string) => Promise<void> | void;
  onError: (message: string) => void;
  className?: string;
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
let scriptPromise: Promise<void> | null = null;
function loadGis() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptPromise = null; reject(new Error("Could not load Google sign-in.")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export function GoogleButton({ onCredential, onError, className }: Props) {
  const [state, setState] = useState<"loading" | "ready" | "waiting" | "verifying" | "unavailable">(() => (CLIENT_ID ? "loading" : "unavailable"));
  const client = useRef<TokenClient | null>(null);
  const cb = useRef({ onCredential, onError });
  useEffect(() => { cb.current = { onCredential, onError }; });

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;
    loadGis()
      .then(() => {
        if (cancelled || !window.google) return;
        client.current = window.google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: "openid email profile",
          prompt: "select_account",
          callback: async (r) => {
            if (!r.access_token) {
              setState("ready");
              if (r.error && r.error !== "access_denied") cb.current.onError(r.error_description ?? r.error);
              return;
            }
            setState("verifying");
            try {
              await cb.current.onCredential(r.access_token);
            } catch (e) {
              cb.current.onError(e instanceof Error ? e.message : "Sign-in failed.");
            } finally {
              setState("ready");
            }
          },
          error_callback: (e) => {
            setState("ready");
            if (e.type === "popup_closed") return;
            cb.current.onError(e.type === "popup_failed_to_open" ? "Your browser blocked the Google window. Allow pop-ups for this site and try again." : (e.message ?? "Google sign-in failed."));
          },
        });
        setState("ready");
      })
      .catch((e: Error) => { cb.current.onError(e.message); setState("unavailable"); });
    return () => { cancelled = true; };
  }, []);

  const busy = state !== "ready" && state !== "unavailable";
  const label =
    state === "verifying" ? "Checking your account…" :
    state === "waiting" ? "Finish in the Google window…" :
    state === "loading" ? "Loading Google sign-in…" :
    state === "unavailable" ? "Google sign-in unavailable" : "Continue with Google";

  return (
    <button
      type="button"
      disabled={busy || state === "unavailable"}
      onClick={() => { if (client.current) { setState("waiting"); client.current.requestAccessToken(); } }}
      className={cn("btn-type flex h-14 w-full items-center gap-3 rounded-2xl px-5 text-[15px] font-semibold transition disabled:cursor-default", busy && "opacity-80", state === "unavailable" && "opacity-50", className)}
    >
      <span className="grid size-8 place-items-center rounded-full bg-white shadow-sm"><GoogleG /></span>
      {label}
      {busy ? <Loader2 className="ml-auto size-4 animate-spin" /> : <ArrowRight className="ml-auto size-4" />}
    </button>
  );
}
