import { useEffect, useState } from "react";
import { adminApiOrigin } from "../adminConfig";

const contentError = (reason) => reason === "configured_release_invalid"
  ? "Publikacja pytań nie przeszła kontroli integralności. Sprawdź plik publikacji na serwerze."
  : reason === "configured_release_unavailable"
    ? "Nie można odczytać wybranej publikacji pytań. Sprawdź jej dostępność na serwerze."
    : "Baza pytań nie jest podłączona do tego środowiska. Skonfiguruj źródło opublikowanych treści na serwerze.";
export function useAdminRead(user, path, validate) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ data: null, error: "", loading: true });
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    setState({ data: null, error: "", loading: true });
    const timer = setTimeout(() => {
      controller.abort();
      if (!disposed) setState({ data: null, loading: false, error: "Odczyt trwa zbyt długo. Spróbuj ponownie." });
    }, 12000);
    void (async () => {
      try {
        const token = await user.getIdToken(attempt > 0);
        if (controller.signal.aborted) return;
        const response = await fetch(`${adminApiOrigin.replace(/\/$/u, "")}/v1/admin/${path}`, {
          headers: { authorization: `Bearer ${token}` }, signal: controller.signal,
        });
        const payload = await response.json();
        if (response.status === 503 && payload?.error?.code === "program_plan_unavailable") {
          if (!disposed && !controller.signal.aborted) setState({ data: null, error: "", loading: false, unpublished: true });
          return;
        }
        if (!response.ok) throw new Error(response.status === 401 || response.status === 403
          ? "Brak dostępu administratora. Sprawdź konto i spróbuj ponownie."
          : payload?.error?.code === "question_inspection_unavailable"
            ? contentError(payload.error.reason)
            : "Nie udało się pobrać danych. Spróbuj ponownie.");
        if (!validate(payload)) throw new Error("Otrzymano nieprawidłowe dane. Spróbuj ponownie.");
        if (!disposed && !controller.signal.aborted) setState({ data: payload, error: "", loading: false });
      } catch (error) {
        if (!disposed && !controller.signal.aborted) setState({ data: null, error: error.message, loading: false });
      } finally { clearTimeout(timer); }
    })();
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [user, path, attempt, validate]);
  return { ...state, refresh: () => setAttempt((value) => value + 1) };
}
