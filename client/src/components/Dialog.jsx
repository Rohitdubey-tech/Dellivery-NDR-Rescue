import { useEffect, useRef } from "react";

/** A pop-up form. Closes on Cancel or Escape, and calls onSubmit with the form's values. */
export default function Dialog({ title, text, submit, onSubmit, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => ref.current.showModal(), []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    onClose();
    onSubmit(values);
  };

  return (
    <dialog ref={ref} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
        <div className="acts">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="main">{submit}</button>
        </div>
      </form>
    </dialog>
  );
}
