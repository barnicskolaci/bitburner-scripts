interface LegacyDocumentListenerEntry {
  wrapped?: EventListener;
  useCapture?: boolean;
  listener: EventListener;
}

interface InfiltrationKeyListenerShim {
  count?: () => number;
  restore: () => void;
}