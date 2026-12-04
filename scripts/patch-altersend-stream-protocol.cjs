const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const base = path.join(root, 'vendor/altersend/packages/core/src')

function patch(relative, replacements) {
  const file = path.join(base, relative)
  let source = fs.readFileSync(file, 'utf8')
  for (const [before, after] of replacements) {
    if (source.includes(after)) continue
    if (!source.includes(before)) {
      throw new Error(`Cannot apply ORYN stream patch to ${relative}: anchor not found`)
    }
    source = source.replace(before, after)
  }
  fs.writeFileSync(file, source)
  console.log('Applied ORYN stream control patch:', relative)
}

patch('worklet/rpc/commands.ts', [
  ["    checkNetwork: 19\n", "    checkNetwork: 19,\n    sendStreamMessage: 20\n"]
])

patch('worklet/transfer/control-channel.ts', [
  ["export interface SessionEnd {\n", "export interface OrynStreamMessage {\n  type: 'oryn-stream-message'\n  messageId: string\n  payload: string\n  peer?: string\n}\n\nexport interface SessionEnd {\n"],
  ["  | SessionEnd\n", "  | OrynStreamMessage\n  | SessionEnd\n"]
])

patch('worklet/transfer/control-validation.ts', [
  ["  type Recognition,\n", "  type Recognition,\n  type OrynStreamMessage,\n"],
  ["    case 'session-end':\n", "    case 'oryn-stream-message': {\n      const v = x as Partial<OrynStreamMessage>\n      return isBoundedString(v.messageId, MAX_ID_LEN) &&\n        typeof v.payload === 'string' && v.payload.length > 0 && v.payload.length <= 60_000\n    }\n    case 'session-end':\n"]
])

patch('worklet/rpc/protocol.ts', [
  ["  checkNetwork(): Promise<NetworkCheckReply>\n", "  checkNetwork(): Promise<NetworkCheckReply>\n  sendStreamMessage(peerKey: string, messageId: string, payload: string): Promise<{ delivered: boolean }>\n"]
])

patch('worklet/transfer/orchestrator.ts', [
  ["  async shareFiles(requests: ShareFileRequest[]): Promise<ShareFilesReply> {\n", "  async sendStreamMessage(peerKey: string, messageId: string, payload: string): Promise<{ delivered: boolean }> {\n    if (this.suspended) throw new BadRequestError('Cannot send stream messages while suspended')\n    if (typeof peerKey !== 'string' || !/^[0-9a-f]{64}$/i.test(peerKey)) throw new BadRequestError('Invalid peer identity')\n    if (typeof messageId !== 'string' || messageId.length < 1 || messageId.length > 128) throw new BadRequestError('Invalid stream message ID')\n    if (typeof payload !== 'string' || payload.length < 1 || payload.length > 60_000) throw new BadRequestError('Stream message payload must be between 1 and 60000 characters')\n    if (!this.authedPeers.has(peerKey)) throw new BadRequestError('Stream messages require an authenticated peer')\n    const session = this.swarm.getSession(peerKey)\n    if (!session) return { delivered: false }\n    session.controlChannel.send({ type: 'oryn-stream-message', messageId, payload })\n    return { delivered: true }\n  }\n\n  async shareFiles(requests: ShareFileRequest[]): Promise<ShareFilesReply> {\n"],
  ["    const authed = this.authedPeers.has(session.peerKey)\n", "    const authed = this.authedPeers.has(session.peerKey)\n    if (message.type === 'oryn-stream-message') {\n      if (!authed) return\n      this.emitIPC({ ...message, peer: session.peerKey })\n      return\n    }\n"]
])
