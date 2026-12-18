import { useCallback, useState } from "react";
import { apiErrorMessage } from "./api";
import { useToast } from "../components/Toast";

interface ConfirmActionOptions<T, R> {
  action: (target: T) => Promise<R>;
  successMessage: string | ((target: T) => string);
  onSuccess?: (result: R, target: T) => void | Promise<void>;
  formatError?: (err: unknown, target: T) => string;
}

export interface ConfirmActionState<T> {
  target: T | null;
  error: string | null;
  loading: boolean;
  request: (target: T) => void;
  cancel: () => void;
  confirm: () => Promise<void>;
}

export function useConfirmAction<T, R = void>(options: ConfirmActionOptions<T, R>): ConfirmActionState<T> {
  const { action, successMessage, onSuccess, formatError } = options;
  const toast = useToast();
  const [target, setTarget] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const request = useCallback((next: T) => {
    setError(null);
    setTarget(next);
  }, []);

  const cancel = useCallback(() => {
    setTarget(null);
    setError(null);
  }, []);

  const confirm = useCallback(async () => {
    if (target === null) return;
    setLoading(true);
    setError(null);
    try {
      const result = await action(target);
      toast.show(typeof successMessage === "function" ? successMessage(target) : successMessage);
      if (onSuccess) await onSuccess(result, target);
      setTarget(null);
    } catch (err) {
      setError(formatError ? formatError(err, target) : apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [action, formatError, onSuccess, successMessage, target, toast]);

  return { target, error, loading, request, cancel, confirm };
}
