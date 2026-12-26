import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles/fonts.css";

// Loaded separately, so the console's styles never reach the customer's chat.
const Chat = lazy(() => import("./chat/Chat.jsx"));
const Console = lazy(() => import("./pages/Console.jsx"));

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Suspense fallback={null}>
      <Routes>
        <Route path="/chat/:token" element={<Chat />} />
        <Route path="/*" element={<Console />} />
      </Routes>
    </Suspense>
  </BrowserRouter>,
);
