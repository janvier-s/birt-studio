/** Pause in the typing after which the XML is applied */
export const AUTO_APPLY_DELAY = 1000;

interface State {
  enabled: boolean;
  /** Typed and not applied */
  dirty: boolean;
  wellFormed: boolean;
  applying: boolean;
  text: string;
  /** The last text BIRT refused: it is not tried again */
  failed: string | null;
}

export const shouldAutoApply = ({ enabled, dirty, wellFormed, applying, text, failed }: State) =>
  enabled && dirty && wellFormed && !applying && text !== failed;
