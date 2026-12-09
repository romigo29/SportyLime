import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AppRouter } from "./app/router.jsx";
import { AuthProvider } from "./features/auth/AuthContext.jsx";
import { ConfirmationProvider } from "./components/Modal.jsx";
import "./styles/variables.css";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ConfirmationProvider><AppRouter /></ConfirmationProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

