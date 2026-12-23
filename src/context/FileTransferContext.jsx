import { createContext, useContext, useRef, useCallback } from 'react';

const FileTransferContext = createContext(null);

/**
 * Allows the Homepage Hero Smart Dropzone (or any switcher)
 * to hand off selected File objects directly into a destination tool route
 * so users never have to upload their file twice.
 */
export function FileTransferProvider({ children }) {
  const pendingFilesRef = useRef([]);

  const setTransferredFiles = useCallback((files) => {
    pendingFilesRef.current = Array.isArray(files) ? files : [files].filter(Boolean);
  }, []);

  const consumeTransferredFiles = useCallback(() => {
    const files = pendingFilesRef.current;
    pendingFilesRef.current = [];
    return files;
  }, []);

  return (
    <FileTransferContext.Provider value={{ setTransferredFiles, consumeTransferredFiles }}>
      {children}
    </FileTransferContext.Provider>
  );
}

export function useFileTransfer() {
  const ctx = useContext(FileTransferContext);
  if (!ctx) {
    return {
      setTransferredFiles: () => {},
      consumeTransferredFiles: () => [],
    };
  }
  return ctx;
}
