// The relay as a Cloudflare Worker (the rules are in relay.js). README.md tells how to deploy it.
import { handle } from './relay.js'

export default { fetch: (request, env) => handle(request, env) }
