import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles/fonts.css";

// Loaded separately, so each part keeps its own styles.
const Chat = lazy(() => import("./chat/Chat.jsx"));
const Console = lazy(() => import("./pages/Console.jsx"));
const Welcome = lazy(() => import("./pages/Welcome.jsx"));

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/chat/:token" element={<Chat />} />
        <Route path="/*" element={<Console />} />
      </Routes>
    </Suspense>
  </BrowserRouter>,
);
