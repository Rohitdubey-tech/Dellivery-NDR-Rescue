import { useEffect, useRef, useState } from "react";
import Icon from "../components/Icon.jsx";

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

/**
 * An incoming voice call. The browser reads the agent's messages aloud and listens for answers.
 * The same answers can be tapped, so it also works where speech recognition does not.
 */
export default function VoiceCall({ chat, words, onAnswer, onSend, onEnd }) {
  const dialog = useRef(null);
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState("About your delivery");
  const spokenId = useRef(0);
  const activeRef = useRef(false);

  useEffect(() => {
    dialog.current.showModal();
    return () => {
      activeRef.current = false;
      speechSynthesis.cancel();
    };
  }, []);

  const latest = chat.messages.findLast((m) => m.author !== "customer");
  useEffect(() => {
    if (!active || !latest || latest.id <= spokenId.current) return;
    spokenId.current = latest.id;
    speak(latest.text);
  }, [active, latest?.id]);

  function speak(text) {
    setCaption(text);
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = words.voice;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-") === words.voice);
    if (voice) speech.voice = voice;
    speech.onend = () => activeRef.current && listen();
    speechSynthesis.speak(speech);
  }

  function listen() {
    if (!Recognition || !activeRef.current) return;
    const recognition = new Recognition();
    recognition.lang = words.voice;
    recognition.onresult = (e) => send(e.results[0][0].transcript);
    recognition.onerror = (e) =>
      setCaption(
        e.error === "not-allowed"
          ? "Allow the microphone to speak, or tap an answer."
          : "I did not hear that. Press Speak and try again, or tap an answer.",
      );
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
      setListening(true);
    } catch {
      // Already listening.
    }
  }

  async function send(text) {
    speechSynthesis.cancel();
    setBusy(true);
    setCaption(text);
    const error = await onSend(text, "voice");
    if (error) setCaption(error);
    setBusy(false);
  }

  const accept = async () => {
    activeRef.current = true;
    await onAnswer(true);
    setActive(true);
  };
  const hangUp = async () => {
    activeRef.current = false;
    if (!active) await onAnswer(false);
    onEnd();
  };

  return (
    <dialog ref={dialog} onCancel={(e) => e.preventDefault()}>
      <div className="ring" aria-hidden="true">
        <Icon name="phone" />
      </div>
      <h2>{active ? "On call with Dellivery" : "Dellivery is calling"}</h2>
      <p aria-live="polite">{caption}</p>
      <div id="keys" role="group" aria-label="Answer by tapping">
        {active &&
          chat.suggestions.map((s) => (
            <button key={s} disabled={busy} onClick={() => send(s)}>
              {s}
            </button>
          ))}
      </div>
      <div className="pair">
        <button className="red" onClick={hangUp}>
          {active ? "Hang up" : "Decline"}
        </button>
        {!active && (
          <button className="green" onClick={accept}>
            Accept
          </button>
        )}
      </div>
      {active && Recognition && (
        <button id="speak" disabled={busy || listening} onClick={listen}>
          {listening ? "Listening" : "Speak"}
        </button>
      )}
    </dialog>
  );
}
