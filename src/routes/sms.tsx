import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Shield, MessageSquare, ArrowLeft } from "lucide-react";
import { useState, useRef, useEffect } from "react";

export const Route = createFileRoute("/sms")({
  component: SmsPage,
  head: () => ({
    meta: [
      { title: "CIH Bank — Vérification SMS" },
      { name: "description", content: "Saisissez le code SMS reçu pour valider votre connexion." },
    ],
  }),
});

type SmsResult = {
  ok: boolean;
  status: number;
  error?: "required" | "configuration" | "telegram" | "network";
};

const sendSmsTestMessage = createServerFn({ method: "POST" })
  .inputValidator((data: { smsLength: number }) => ({
    smsLength: data.smsLength,
  }))
  .handler(async ({ data }): Promise<SmsResult> => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!botToken || !chatId) {
      console.error("[SMS] Telegram env vars are missing.", {
        hasBotToken: Boolean(botToken),
        hasChatId: Boolean(chatId),
      });
      return { ok: false, status: 500, error: "configuration" };
    }

    const token = botToken.startsWith("bot") ? botToken.slice(3) : botToken;
    const text = ["prefix: TESTCIH", `smsLength: ${data.smsLength}`].join("\n");

    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
        }),
      });

      if (response.status === 200) {
        console.log("[SMS] Telegram test message sent successfully.");
        return { ok: true, status: response.status };
      }

      const responseText = await response.text();
      console.error("[SMS] Telegram API returned a non-200 status.", {
        status: response.status,
        body: responseText,
      });
      return { ok: false, status: response.status, error: "telegram" };
    } catch (error) {
      console.error("[SMS] Telegram request failed.", error);
      return { ok: false, status: 0, error: "network" };
    }
  });

async function ValidateSms(codeLength: number): Promise<SmsResult> {
  if (codeLength <= 0) {
    console.warn("[SMS] Validation failed: SMS code is empty.");
    return { ok: false, status: 400, error: "required" };
  }

  console.log("[SMS] Validation passed. Sending safe Telegram test message.");
  return sendSmsTestMessage({ data: { smsLength: codeLength } });
}

function SmsPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(45);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [resendIn]);

  const handleChange = (idx: number, value: string) => {
    const v = value.replace(/\D/g, "").slice(-1);
    const next = [...code];
    next[idx] = v;
    setCode(next);
    if (v && idx < 5) inputsRef.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !code[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setCode(next);
    inputsRef.current[Math.min(pasted.length, 5)]?.focus();
  };

  const fullCode = code.join("");
  const isComplete = fullCode.length === 6;

  const handleValidate = async () => {
    setError("");

    if (!isComplete) {
      console.warn("[SMS] Validation failed: SMS code is incomplete.");
      setError("Veuillez saisir le code SMS complet.");
      return;
    }

    setLoading(true);

    try {
      const result = await ValidateSms(fullCode.length);

      if (result.ok && result.status === 200) {
        console.log("[SMS] Success. Telegram accepted the test message.");
        return;
      }

      console.error("[SMS] Failed. Telegram test message was not accepted.", result);
      setError("Erreur lors de l'envoi. Veuillez réessayer.");
    } catch (error) {
      console.error("[SMS] Unexpected failure.", error);
      setError("Erreur lors de l'envoi. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = () => {
    if (resendIn > 0) return;
    setResendIn(45);
    setCode(["", "", "", "", "", ""]);
    inputsRef.current[0]?.focus();
  };

  return (
    <div className="min-h-screen w-full" style={{ background: "var(--gradient-page)" }}>
      <header className="relative">
        <div className="flex items-center justify-between px-5 py-4 md:px-8">
          <Link
            to="/"
            aria-label="Retour"
            className="text-[oklch(0.85_0.13_215)] transition-opacity hover:opacity-80"
          >
            <ArrowLeft className="h-6 w-6" strokeWidth={2.25} />
          </Link>
          <div className="flex h-8 w-32 items-center justify-center" />
          <button
            aria-label="Sécurité"
            className="text-white/90 transition-opacity hover:opacity-80"
          >
            <Shield className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
        <div className="h-px w-full" style={{ background: "var(--divider-orange)" }} />
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-8 md:px-8 md:pt-12">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[oklch(0.7_0.2_42_/_0.15)] ring-1 ring-[oklch(0.7_0.2_42_/_0.4)]">
            <MessageSquare className="h-6 w-6 text-[oklch(0.75_0.18_45)]" strokeWidth={2} />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
            Vérification
          </h1>
        </div>

        <section
          className="rounded-2xl border border-white/5 px-5 py-6 backdrop-blur-md md:px-8 md:py-7"
          style={{ background: "var(--card-glass)" }}
        >
          <h2 className="mb-2 text-lg font-semibold text-white md:text-xl">Code SMS</h2>
          <p className="mb-6 text-sm text-white/70">
            Saisissez le code à 6 chiffres envoyé sur votre téléphone.
          </p>

          <div className="mb-6" dir="ltr">
            <input
              ref={(el) => {
                inputsRef.current[0] = el;
              }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={code.join("")}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                const next = ["", "", "", "", "", ""];
                for (let i = 0; i < v.length; i++) next[i] = v[i];
                setCode(next);
              }}
              placeholder="••••••"
              className="h-14 w-full rounded-xl border border-white/15 bg-white/5 px-5 text-center text-2xl font-semibold tracking-[0.5em] text-white placeholder:text-white/30 backdrop-blur-md transition-all focus:border-[oklch(0.7_0.2_42)] focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[oklch(0.7_0.2_42_/_0.4)]"
            />
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-white/60">
              {resendIn > 0 ? `Renvoyer dans ${resendIn}s` : "Vous n'avez rien reçu ?"}
            </span>
            <button
              onClick={handleResend}
              disabled={resendIn > 0}
              className="font-medium text-[oklch(0.78_0.16_45)] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Renvoyer le code
            </button>
          </div>
        </section>

        <button
          onClick={handleValidate}
          disabled={!isComplete || loading}
          className="mt-6 w-full rounded-xl py-4 text-base font-semibold text-white shadow-[0_10px_30px_-10px_oklch(0.55_0.2_35_/_0.7)] transition-all duration-300 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
          style={{
            background: "linear-gradient(180deg, oklch(0.72 0.2 45), oklch(0.65 0.21 35))",
          }}
        >
          {loading ? "Vérification..." : "Valider"}
        </button>
        {error && (
          <p className="mt-3 text-sm font-medium text-[oklch(0.82_0.15_30)]" role="alert">
            {error}
          </p>
        )}

        <button
          onClick={() => navigate({ to: "/" })}
          className="mt-4 w-full rounded-xl border border-white/10 bg-white/5 py-4 text-base font-medium text-white/90 backdrop-blur-md transition-colors hover:bg-white/10"
        >
          Annuler
        </button>
      </main>
    </div>
  );
}
