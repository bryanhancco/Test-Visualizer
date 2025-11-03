"use client";

import React, { useState, useRef } from "react";

type QuestionRow = {
  pregunta: string;
  alternativa_a: string;
  alternativa_b: string;
  alternativa_c: string;
  alternativa_d: string;
  alternativa_e: string;
  alternativa_correcta: string; // single char a-e
  retroalimentacion_a: string;
  retroalimentacion_b: string;
  retroalimentacion_c: string;
  retroalimentacion_d: string;
  retroalimentacion_e: string;
};

type AnswerRecord = {
  index: number;
  selected: string;
  correct: boolean;
  timeMs: number;
};

const expectedHeaders = [
  "pregunta",
  "alternativa_a",
  "alternativa_b",
  "alternativa_c",
  "alternativa_d",
  "alternativa_e",
  "alternativa_correcta",
  "retroalimentacion_a",
  "retroalimentacion_b",
  "retroalimentacion_c",
  "retroalimentacion_d",
  "retroalimentacion_e",
];

function parseCSVText(text: string): string[][] {
  const lines = text.split(/\r?\n/);
  const rows: string[][] = [];
  for (let rawLine of lines) {
    // skip empty lines
    if (rawLine.trim() === "") continue;
    const row: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      if (ch === '"') {
        if (inQuotes && rawLine[i + 1] === '"') {
          cur += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        row.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    row.push(cur);
    rows.push(row.map((c) => c.trim()));
  }
  return rows;
}

export default function Home() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // test runtime state
  const [running, setRunning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [questionStartTime, setQuestionStartTime] = useState<number | null>(null);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [pendingRecord, setPendingRecord] = useState<AnswerRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function resetRunState() {
    setRunning(false);
    setCurrentIndex(0);
    setAnswers([]);
    setStartTime(null);
    setQuestionStartTime(null);
  }

  function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      try {
        const rows = parseCSVText(text);
        if (rows.length === 0) {
          setError("CSV vacío o no contiene filas");
          setQuestions(null);
          return;
        }
        const headers = rows[0].map((h) => h.toLowerCase());
        // validate headers
        const mismatch = expectedHeaders.filter((h, i) => headers[i] !== h);
        if (headers.length < expectedHeaders.length) {
          setError("CSV no tiene todas las columnas esperadas.");
          setQuestions(null);
          return;
        }
        // more flexible: check that all expected headers appear in order within first row
        for (let i = 0; i < expectedHeaders.length; i++) {
          if (headers[i] !== expectedHeaders[i]) {
            setError(
              `Encabezados inválidos. Se esperaba '${expectedHeaders[i]}' en la posición ${
                i + 1
              } pero se encontró '${headers[i] ?? ""}'.`
            );
            setQuestions(null);
            return;
          }
        }

        const parsed: QuestionRow[] = [];
        for (let r = 1; r < rows.length; r++) {
          const row = rows[r];
          if (row.every((c) => c === "")) continue; // skip empty
          // if row shorter, fill with empty strings
          const full = [...row];
          while (full.length < expectedHeaders.length) full.push("");
          const q: QuestionRow = {
            pregunta: full[0] || "",
            alternativa_a: full[1] || "",
            alternativa_b: full[2] || "",
            alternativa_c: full[3] || "",
            alternativa_d: full[4] || "",
            alternativa_e: full[5] || "",
            alternativa_correcta: (full[6] || "").toLowerCase(),
            retroalimentacion_a: full[7] || "",
            retroalimentacion_b: full[8] || "",
            retroalimentacion_c: full[9] || "",
            retroalimentacion_d: full[10] || "",
            retroalimentacion_e: full[11] || "",
          };
          parsed.push(q);
        }
        if (parsed.length === 0) {
          setError("No se encontraron preguntas en el archivo.");
          setQuestions(null);
          return;
        }
        setQuestions(parsed);
        resetRunState();
      } catch (err) {
        setError("Error procesando CSV: " + String(err));
        setQuestions(null);
      }
    };
    reader.readAsText(f, "UTF-8");
  }

  function startTest() {
    if (!questions || questions.length === 0) return;
    setRunning(true);
    setCurrentIndex(0);
    setAnswers([]);
    const now = Date.now();
    setStartTime(now);
    setQuestionStartTime(now);
  }

  function restartTest() {
    if (!questions) return;
    setRunning(true);
    setCurrentIndex(0);
    setAnswers([]);
    const now = Date.now();
    setStartTime(now);
    setQuestionStartTime(now);
  }

  function getFeedbackFor(q: QuestionRow, choice: string) {
    switch (choice.toLowerCase()) {
      case "a":
        return q.retroalimentacion_a;
      case "b":
        return q.retroalimentacion_b;
      case "c":
        return q.retroalimentacion_c;
      case "d":
        return q.retroalimentacion_d;
      case "e":
        return q.retroalimentacion_e;
      default:
        return "";
    }
  }

  function answerCurrent(choice: string) {
    if (!questions || questionStartTime == null || startTime == null) return;
    const q = questions[currentIndex];
    const now = Date.now();
    const timeMs = now - (questionStartTime || now);
    const correct = choice.toLowerCase() === (q.alternativa_correcta || "").toLowerCase();
    const record: AnswerRecord = {
      index: currentIndex,
      selected: choice.toLowerCase(),
      correct,
      timeMs,
    };
    // set pending and show feedback instead of immediately advancing
    setPendingRecord(record);
    setFeedbackVisible(true);
  }

  function continueToNext() {
    if (!questions || pendingRecord == null) return;
    // push pending to answers
    setAnswers((prev) => [...prev, pendingRecord]);
    const next = pendingRecord.index + 1;
    setPendingRecord(null);
    setFeedbackVisible(false);
    if (next >= questions.length) {
      // finish
      setRunning(false);
      setCurrentIndex(questions.length);
      setQuestionStartTime(null);
    } else {
      setCurrentIndex(next);
      setQuestionStartTime(Date.now());
    }
  }

  const total = questions?.length ?? 0;
  const correctCount = answers.filter((a) => a.correct).length;
  const incorrectCount = answers.filter((a) => !a.correct).length;
  const finished = questions && !running && answers.length > 0 && answers.length === questions.length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-50 to-white/60 p-8 dark:from-black dark:to-black">
      <div className="mx-auto max-w-3xl bg-white dark:bg-zinc-900 p-6 shadow-xl rounded-xl border border-zinc-100 dark:border-zinc-800">
        <header className="flex items-start gap-4">
          <div className="flex-1">
            <h1 className="text-2xl font-semibold mb-1 text-zinc-900 dark:text-zinc-50">Visualizador de pruebas</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Carga un archivo CSV con preguntas y ejecuta la prueba en tiempo real.</p>
          </div>
          <div className="text-right text-sm text-zinc-500">{fileName ?? "Ningún archivo"}</div>
        </header>

        <div className="mb-4 mt-4">
          <label className="block mb-2 font-medium">Subir archivo CSV</label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFilePicked}
            className="mb-2"
          />
          {fileName && <div className="text-sm text-zinc-600">Archivo: <strong className="text-zinc-800 dark:text-zinc-100">{fileName}</strong></div>}
          {error && <div className="mt-2 text-red-600">{error}</div>}
        </div>

        <div className="flex gap-3 mb-6 items-center">
          <button
            className="px-4 py-2 bg-sky-600 text-white rounded-lg shadow hover:bg-sky-700 disabled:opacity-50"
            onClick={startTest}
            disabled={!questions || questions.length === 0 || running}
          >
            Iniciar prueba
          </button>
          <button
            className="px-4 py-2 border rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800"
            onClick={() => {
              // clear file and allow upload again
              setFileName(null);
              setQuestions(null);
              setError(null);
              resetRunState();
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          >
            Cargar otro archivo
          </button>
          <div className="ml-auto text-sm text-zinc-600">Prueba: <span className="font-medium text-zinc-800 dark:text-zinc-100">{fileName ?? "—"}</span></div>
        </div>

        {!questions && !error && (
          <div className="text-sm text-zinc-500">Sube un CSV con las columnas esperadas para comenzar.</div>
        )}

        {questions && (
          <div>
            <div className="mb-4 text-sm text-zinc-700">Preguntas cargadas: <span className="font-medium">{questions.length}</span></div>

            {/* progress */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
                <div>Progreso</div>
                <div>{Math.min(100, Math.round(((answers.length + (feedbackVisible ? 1 : 0)) / (total || 1)) * 100))}%</div>
              </div>
              <div className="w-full bg-zinc-100 h-2 rounded-full overflow-hidden dark:bg-zinc-800">
                <div
                  className="h-2 bg-sky-500 transition-all"
                  style={{ width: `${Math.min(100, Math.round(((answers.length + (feedbackVisible ? 1 : 0)) / (total || 1)) * 100))}%` }}
                />
              </div>
            </div>

            {running && currentIndex < total && (
              <div className="space-y-4">
                <div className="text-sm text-zinc-500">Pregunta {currentIndex + 1} / {total}</div>
                <div className="text-lg font-medium">{questions[currentIndex].pregunta}</div>
                <div className="grid grid-cols-1 gap-2 mt-2">
                  {(["a","b","c","d","e"] as const).map((key) => {
                    const label = (questions[currentIndex] as any)[`alternativa_${key}`] || "";
                    const isPending = feedbackVisible && pendingRecord?.index === currentIndex;
                    const correctKey = (questions[currentIndex].alternativa_correcta || "").toLowerCase();
                    const isCorrect = key === correctKey;
                    const isSelected = pendingRecord ? pendingRecord.selected === key : false;
                    const baseClasses = "text-left px-4 py-3 rounded-lg border flex items-center gap-3";
                    let stateClasses = "border-zinc-200 bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:border-zinc-700";
                    if (isPending) {
                      if (isCorrect) stateClasses = "border-green-300 bg-green-50";
                      else if (isSelected && !isCorrect) stateClasses = "border-red-300 bg-red-50";
                      else stateClasses = "border-zinc-200 bg-white/80";
                    } else {
                      stateClasses = "border-zinc-200 bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700";
                    }
                    return (
                      <button
                        key={key}
                        className={`${baseClasses} ${stateClasses}`}
                        onClick={() => !feedbackVisible && answerCurrent(key)}
                        disabled={feedbackVisible}
                        aria-pressed={isSelected}
                      >
                        <span className="w-8 h-8 flex items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-700 font-semibold">{key.toUpperCase()}</span>
                        <div className="flex-1 text-sm text-zinc-800 dark:text-zinc-100">{label}</div>
                        {isPending && isSelected && (
                          <div className={`text-sm font-medium ${isCorrect ? 'text-green-700' : 'text-red-700'}`}>{isCorrect ? 'Tu respuesta' : 'Tu respuesta'}</div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {feedbackVisible && pendingRecord && (
                  <div className="mt-4 p-4 border rounded-lg bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <div className={`font-semibold ${pendingRecord.correct ? "text-green-700" : "text-red-700"}`}>
                        {pendingRecord.correct ? "Correcto ✅" : "Incorrecto ❌"}
                      </div>
                      <div className="text-xs text-zinc-500">Tiempo: {Math.round(pendingRecord.timeMs / 1000 * 10) / 10}s</div>
                    </div>
                    <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
                      {getFeedbackFor(questions[currentIndex], pendingRecord.selected) || "Sin retroalimentación proporcionada."}
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <button className="px-3 py-1 bg-sky-600 text-white rounded-lg shadow" onClick={continueToNext}>
                        Siguiente
                      </button>
                      <div className="text-sm text-zinc-500">La respuesta correcta es: <strong className="ml-1 text-zinc-900 dark:text-zinc-100">{(questions[currentIndex].alternativa_correcta || "").toUpperCase()}</strong></div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!running && !finished && answers.length === 0 && (
              <div className="text-sm text-zinc-600">Presiona "Iniciar prueba" para comenzar.</div>
            )}

            {!running && answers.length > 0 && !finished && (
              <div className="text-sm text-zinc-600">Procesando respuestas...</div>
            )}

            {finished && (
              <div className="mt-6">
                <h2 className="text-xl font-semibold">Resumen</h2>
                <div className="mt-2">
                  <div>Total preguntas: {total}</div>
                  <div>Aciertos: {correctCount}</div>
                  <div>Fallos: {incorrectCount}</div>
                  <div>
                    Porcentaje: {Math.round((correctCount / total) * 100)}%
                  </div>
                  <div>
                    Tiempo total: {startTime ? Math.round((Date.now() - startTime)/1000) : 0} segundos
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    className="px-4 py-2 bg-green-600 text-white rounded"
                    onClick={() => restartTest()}
                  >
                    Reiniciar prueba
                  </button>
                  <button
                    className="px-4 py-2 border rounded"
                    onClick={() => {
                      // allow retake but keep answers for review
                      setAnswers([]);
                      setCurrentIndex(0);
                      setStartTime(null);
                    }}
                  >
                    Borrar resultados (volver a empezar sin iniciar)
                  </button>
                </div>

                <div className="mt-6">
                  <h3 className="font-medium mb-2">Detalle por pregunta</h3>
                  <ol className="list-decimal ml-6 space-y-3">
                    {questions.map((q, i) => {
                      const rec = answers.find((a) => a.index === i);
                      const selected = rec?.selected ?? "-";
                      const correct = q.alternativa_correcta || "";
                      const feedback = rec ? getFeedbackFor(q, rec.selected) : "";
                      return (
                        <li key={i}>
                          <div className="font-medium">{q.pregunta}</div>
                          <div>Seleccionado: {selected.toUpperCase()} • Correcta: {correct.toUpperCase()}</div>
                          {feedback && <div className="text-sm text-zinc-700 mt-1">Retroalimentación: {feedback}</div>}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
