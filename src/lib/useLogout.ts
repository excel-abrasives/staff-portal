import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiErrorMessage } from "./api";
import { useAuth } from "./auth";
import { useToast } from "../components/Toast";

/** Shared logout action: toast on failure, navigate only when the server has cleared the session. */
export function useLogout(): { loggingOut: boolean; logout: () => Promise<void> } {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      toast.show(
        `Could not sign out — you are still signed in. ${apiErrorMessage(err)} Try again.`,
        "error",
      );
    } finally {
      setLoggingOut(false);
    }
  };

  return { loggingOut, logout: handleLogout };
}
