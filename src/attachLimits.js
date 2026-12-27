// What may be attached to a message, the same numbers as the server's (server/lib/bigUpload.js — server/test/videoAttachment.test.js holds
// the two together): checked the moment a file is picked, before a byte is sent (change video-attachment-upload)
export const PART = 4 * 1024 * 1024
export const PLAIN_MAX = 50 * 1024 * 1024
export const MEDIA_MAX = 300 * 1024 * 1024
