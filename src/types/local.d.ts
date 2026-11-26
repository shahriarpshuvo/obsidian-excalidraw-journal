declare global {
  interface Window {
    ExcalidrawAutomate: ExcalidrawAutomate;
    pdfjsLib?: {
      getDocument(args: { data: Uint8Array }): {
        promise: Promise<{
          numPages: number;
          getPage(n: number): Promise<{
            getViewport(args: { scale: number }): {
              width: number;
              height: number;
              rotation: number;
            };
          }>;
          destroy?(): Promise<void>;
        }>;
      };
    };
  }
}

export {};
