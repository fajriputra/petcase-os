'use client';

import { useCallback, useRef, useState } from 'react';
import type { z } from 'zod';

type FieldErrors<V> = Partial<Record<keyof V & string, string>>;

/**
 * Hook form tipis berbasis Zod. Sengaja tanpa validasi bawaan browser:
 * - validasi dijalankan saat blur (setelah field disentuh), saat mengetik bila field sudah error, dan saat submit;
 * - pesan galat ditampilkan oleh komponen Field (border merah + teks), bukan balon bawaan browser;
 * - saat submit gagal, fokus dipindahkan ke field pertama yang tidak valid.
 */
export function useZodForm<S extends z.ZodTypeAny>(schema: S, initialValues: z.input<S>) {
  type Values = z.input<S>;
  type Key = keyof Values & string;

  const [values, setValues] = useState<Values>(initialValues);
  const [errors, setErrors] = useState<FieldErrors<Values>>({});
  const touched = useRef<Set<string>>(new Set());
  const initialValuesRef = useRef<Values>(initialValues);
  const valuesRef = useRef<Values>(values);
  valuesRef.current = values;
  const errorsRef = useRef<FieldErrors<Values>>(errors);
  errorsRef.current = errors;

  const collectIssues = useCallback(
    (candidate: Values, only?: readonly string[]): FieldErrors<Values> => {
      const parsed = schema.safeParse(candidate);
      if (parsed.success) {
        return {};
      }
      const result: FieldErrors<Values> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '') as Key;
        if (!key || (only && !only.includes(key)) || result[key]) {
          continue;
        }
        result[key] = issue.message;
      }
      return result;
    },
    [schema],
  );

  const setValue = useCallback(
    <K extends Key>(name: K, value: Values[K]) => {
      const next = { ...valuesRef.current, [name]: value } as Values;
      valuesRef.current = next;
      setValues(next);

      const keysToValidate = new Set<string>();
      if (touched.current.has(name)) {
        keysToValidate.add(name);
      }
      for (const errKey of Object.keys(errorsRef.current)) {
        keysToValidate.add(errKey);
      }
      if (keysToValidate.size > 0) {
        const target = Array.from(keysToValidate);
        const issues = collectIssues(next, target);
        setErrors((prev) => {
          const copy = { ...prev };
          for (const key of target) {
            const k = key as Key;
            if (issues[k]) {
              copy[k] = issues[k];
            } else {
              delete copy[k];
            }
          }
          return copy;
        });
      }
    },
    [collectIssues],
  );

  const blur = useCallback(
    (name: Key) => {
      touched.current.add(name);
      const issues = collectIssues(valuesRef.current, [name]);
      setErrors((prev) => {
        const copy = { ...prev };
        if (issues[name]) {
          copy[name] = issues[name];
        } else {
          delete copy[name];
        }
        return copy;
      });
    },
    [collectIssues],
  );

  /**
   * Validasi seluruh form atau sebagian field (untuk wizard bertahap).
   * Mengembalikan data ter-parse bila valid; `null` bila ada galat (fokus pindah ke field pertama yang salah).
   */
  const validate = useCallback(
    (only?: readonly Key[]): z.output<S> | null => {
      const issues = collectIssues(valuesRef.current, only);
      const keys = Object.keys(issues) as Key[];
      const targetKeys = only ?? (Object.keys(valuesRef.current as object) as Key[]);
      for (const k of targetKeys) {
        touched.current.add(k);
      }
      setErrors((prev) => {
        const copy = { ...prev };
        for (const k of targetKeys) {
          delete copy[k];
        }
        return { ...copy, ...issues };
      });
      if (keys.length > 0) {
        const first = targetKeys.find((k) => issues[k]);
        if (first) {
          requestAnimationFrame(() => document.getElementById(first)?.focus());
        }
        return null;
      }
      const parsed = schema.safeParse(valuesRef.current);
      return parsed.success ? (parsed.data as z.output<S>) : null;
    },
    [collectIssues, schema],
  );

  const setFieldError = useCallback((name: Key, message: string) => {
    touched.current.add(name);
    setErrors((prev) => ({ ...prev, [name]: message }));
    requestAnimationFrame(() => document.getElementById(name)?.focus());
  }, []);

  const reset = useCallback((next?: Values) => {
    touched.current.clear();
    setErrors({});
    const base = next ?? initialValuesRef.current;
    valuesRef.current = base;
    setValues(base);
  }, []);

  const handleSubmit = useCallback(
    (onValid: (data: z.output<S>) => void) => (e: { preventDefault: () => void }) => {
      e.preventDefault();
      const parsed = validate();
      if (parsed !== null) {
        onValid(parsed);
      }
    },
    [validate],
  );

  return {
    values,
    errors,
    setValue,
    blur,
    touch: blur,
    validate,
    handleSubmit,
    setFieldError,
    reset,
  };
}
