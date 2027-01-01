// First name only, letters only, so a greeting cannot carry a link or a message.
module.exports = name => (String(name || '').trim().split(/\s+/)[0].match(/^[\p{L}\p{M}'’-]{1,30}/u) || ['there'])[0];
