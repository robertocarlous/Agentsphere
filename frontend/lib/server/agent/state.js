const conv = new Map();

function getConversationHistory(id) {
  const key = String(id || "default");
  return conv.get(key) || [];
}

function appendToConversation(id, message) {
  const key = String(id || "default");
  const arr = conv.get(key) || [];
  arr.push(message);
  conv.set(key, arr);
}

module.exports = { getConversationHistory, appendToConversation };
