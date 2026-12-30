// A deployed Cloudflare module must export only its fetch handler, not
// utility constants used by local API integration tests.
export {default} from './club-worker.js';
