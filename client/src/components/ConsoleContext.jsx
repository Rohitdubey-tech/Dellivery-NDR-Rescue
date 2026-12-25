import { createContext, useCallback, useContext, useState } from "react";
import Dialog from "./Dialog.jsx";

const ConsoleContext = createContext(null);
export const useConsole = () => useContext(ConsoleContext);

/** Shares the warning message, the "are you sure?" pop-up, and an error-safe way to run actions. */
export function ConsoleProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [question, setQuestion] = useState(null);

  const notify = useCallback((text) => {
    const key = Date.now();
    setToast({ text, key });
    setTimeout(() => setToast((t) => (t?.key === key ? null : t)), 6000);
  }, []);

  /** Runs an action and shows its error message if it fails. */
  const run = useCallback(
    async (action) => {
      try {
        return await action();
      } catch (e) {
        notify(e.message);
      }
    },
    [notify],
  );

  return (
    <ConsoleContext.Provider value={{ notify, run, ask: setQuestion }}>
      {children}
      {question && <Dialog {...question} onClose={() => setQuestion(null)} />}
      {toast && (
        <p id="toast" role="alert" key={toast.key}>
          {toast.text}
        </p>
      )}
    </ConsoleContext.Provider>
  );
}
