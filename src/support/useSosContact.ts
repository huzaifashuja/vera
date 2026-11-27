import { useEffect, useState } from 'react';

import { loadSosContact, onSosContactChange } from './contact';
import type { SosContact } from './rules';

/** The saved contact, kept current when it is added, edited or removed anywhere in the app. */
export function useSosContact(): { contact: SosContact | null; loaded: boolean } {
  const [state, setState] = useState<{ contact: SosContact | null; loaded: boolean }>({ contact: null, loaded: false });
  useEffect(() => {
    let alive = true;
    void loadSosContact().then((c) => {
      if (alive) setState({ contact: c, loaded: true });
    });
    const off = onSosContactChange((c) => {
      if (alive) setState({ contact: c, loaded: true });
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}
