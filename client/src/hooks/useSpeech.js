import { useState, useRef, useCallback, useEffect } from 'react';

export function useSpeech() {
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const recognitionRef = useRef(null);

  const speechRecognitionSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const speechSynthesisSupported =
    typeof window !== 'undefined' && Boolean(window.speechSynthesis);

  const startListening = useCallback(
    (onTranscript, onError) => {
      if (!speechRecognitionSupported) {
        if (onError) onError('Speech recognition is not supported in this browser.');
        return;
      }

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = (event) => {
        setIsListening(false);
        if (onError) onError(`Microphone error: ${event.error}`);
      };
      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        if (onTranscript) {
          onTranscript(transcript, event.results[event.results.length - 1]?.isFinal);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    },
    [speechRecognitionSupported]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const speakText = useCallback(
    (text, messageId) => {
      if (!speechSynthesisSupported || !text) return;
      window.speechSynthesis.cancel();

      const cleanText = text.replace(/```[\s\S]*?```/g, 'Code block omitted.').replace(/[#*_`]/g, '');
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);

      setSpeakingMessageId(messageId);
      window.speechSynthesis.speak(utterance);
    },
    [speechSynthesisSupported]
  );

  const stopSpeaking = useCallback(() => {
    if (speechSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, [speechSynthesisSupported]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
      if (speechSynthesisSupported) window.speechSynthesis.cancel();
    };
  }, [speechSynthesisSupported]);

  return {
    speechRecognitionSupported,
    speechSynthesisSupported,
    isListening,
    speakingMessageId,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
