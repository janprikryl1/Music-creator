import T from '../../core/transport.js';
import { toast } from '../../ui/toast.jsx';

/** přehrát / pauza s hlášením, když prohlížeč neumí zvuk */
export function togglePlay() {
  if (!T.toggle()) toast('Prohlížeč nepodporuje Web Audio — přehrávání není možné', 'err');
}
