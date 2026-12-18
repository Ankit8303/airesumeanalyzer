import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

const getSpeechRecognitionApi = () => {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

/**
 * Shared Web Speech API dictation hook with support detection,
 * fresh callback ref, error toasts, and unmount cleanup.
 */
export const useSpeechDictation = ({ onTranscript, lang = "en-US" } = {}) => {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const isSpeechSupported = Boolean(getSpeechRecognitionApi());

  const stopDictation = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const toggleDictation = useCallback(() => {
    const SpeechRecognitionApi = getSpeechRecognitionApi();
    if (!SpeechRecognitionApi) return;

    if (isListening && recognitionRef.current) {
      stopDictation();
      return;
    }

    try {
      const recognition = new SpeechRecognitionApi();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = lang;

      recognition.onresult = (event) => {
        const chunks = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          if (event.results[i].isFinal) {
            chunks.push(event.results[i][0].transcript);
          }
        }
        const transcript = chunks.join(" ").trim();
        if (transcript && typeof onTranscriptRef.current === "function") {
          onTranscriptRef.current(transcript);
        }
      };

      recognition.onerror = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          setIsListening(false);
        }
        toast.error("Voice dictation error or microphone permission denied.");
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      toast.error("Could not start voice dictation.");
    }
  }, [isListening, lang, stopDictation]);

  return {
    isSpeechSupported,
    isListening,
    toggleDictation,
    stopDictation,
  };
};
