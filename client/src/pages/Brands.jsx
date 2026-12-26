import { useEffect, useState } from "react";
import { useConsole } from "../components/ConsoleContext.jsx";
import { ops } from "../lib/api.js";
import { LANGUAGE } from "../lib/labels.js";

const TONES = { friendly: "Friendly", formal: "Formal" };
const ACTIONS = {
  reattempt: "Book a slot",
  address: "Fix address",
  prepaid: "Online payment",
  rto: "Confirm return",
};

function Options({ legend, type, name, options, chosen, onChange }) {
  const toggle = (value) => {
    if (type === "radio") return onChange(value);
    onChange(chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]);
  };
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="opts">
        {Object.entries(options).map(([value, text]) => (
          <label key={value}>
            <input
              type={type}
              name={name}
              checked={type === "radio" ? chosen === value : chosen.includes(value)}
              onChange={() => toggle(value)}
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function BrandCard({ initial }) {
  const { run } = useConsole();
  const [brand, setBrand] = useState(initial);
  const [saved, setSaved] = useState(false);

  /** Saves right away. If the server says no, the old setting stays. */
  const change = (field) => (value) =>
    run(async () => {
      setBrand(await ops("brands", { ...brand, [field]: value }));
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    });

  return (
    <form className="bc">
      <h2>
        {brand.brand}
        <span role="status">{saved && "Saved"}</span>
      </h2>
      <Options
        legend="Tone"
        type="radio"
        name="tone"
        options={TONES}
        chosen={brand.tone}
        onChange={change("tone")}
      />
      <Options
        legend="The agent may"
        type="checkbox"
        name="allowed_actions"
        options={ACTIONS}
        chosen={brand.allowed_actions}
        onChange={change("allowed_actions")}
      />
      <Options
        legend="Languages"
        type="checkbox"
        name="languages"
        options={LANGUAGE}
        chosen={brand.languages}
        onChange={change("languages")}
      />
    </form>
  );
}

export default function Brands() {
  const { run } = useConsole();
  const [brands, setBrands] = useState([]);
  useEffect(() => void run(async () => setBrands((await ops("brands")).brands)), [run]);

  return (
    <section className="view page">
      <h1>Brands</h1>
      <p className="lede">
        Choose how the agent speaks for each brand and what it may do. Changes apply to the next message.
      </p>
      <div id="brands">
        {brands.map((b) => (
          <BrandCard key={b.brand} initial={b} />
        ))}
      </div>
    </section>
  );
}
