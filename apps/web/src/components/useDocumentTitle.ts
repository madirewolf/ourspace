import { useEffect } from "react";

const DEFAULT_TITLE = "ourspace — make your corner of the internet";

/** Sets the tab title while mounted (null leaves the default). */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    document.title = title ?? DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title]);
}
