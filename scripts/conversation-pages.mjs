// Render only trusted, validated fixture names before serving requests.
export function createConversationPages(conditions) {
  if (!conditions.length || conditions.some(name => typeof name !== 'string' || !name || /[^a-z0-9-]/.test(name))) {
    throw new Error('Invalid conversation fixture name')
  }
  // Independent local storage for peer fixtures, preserving same-origin sample clock access.
  const peerStorage = '<script>const items=new Map();Object.defineProperty(window,"localStorage",{value:{getItem(k){return items.get(k)??null},setItem(k,v){items.set(k,String(v))},removeItem(k){items.delete(k)},clear(){items.clear()},key(i){return [...items.keys()][i]??null},get length(){return items.size}}})</script>'
  return new Map(conditions.map(name => [
    name,
    {
      host: `<!doctype html><title>Lira conversation test</title><script type="module" src="/${name}/conversation.js"></script>`,
      peer: `<!doctype html><title>Lira conversation test</title>${peerStorage}<script type="module" src="/${name}/conversation-peer.js"></script>`,
    },
  ]))
}
