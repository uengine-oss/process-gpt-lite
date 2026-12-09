// A chat's key for who answers it (src/chatAgent.js, server lib/localAgents/chat.js): its thread id, and ':<conversation>' for one
// conversation of the main chat (the server makes the same key) — and whether an agent is a CLI of the person's PC (not 「기본」).
// Kept apart from chatAgent.js (which asks the server) so the composer's pure rules (src/composerPlus.js) use them without it.
export const keyOf = (threadId, conv = null) => (threadId ? (conv ? `${threadId}:${conv}` : String(threadId)) : null)
export const isLocal = (agent) => !!agent && agent !== 'default'
