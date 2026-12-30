const KEEP = 'rhythm-game.key'

/** 主人自己那条链接后面带着钥匙：…/#k=钥匙。记下来就从地址栏抹掉，免得复制网址时一起发出去 */
export function takeKey(): string {
  const found = /[#&]k=([\w-]{43})(?![\w-])/.exec(globalThis.location?.hash ?? '')?.[1]
  if (found) {
    try { localStorage.setItem(KEEP, found) } catch { /* 不让存就只管这一次 */ }
    history.replaceState(null, '', location.pathname + location.search)
    return found
  }
  try { return localStorage.getItem(KEEP) ?? '' } catch { return '' }
}

/** 钥匙不对就丢掉，别每次打开都拿它去试 */
export function dropKey() { try { localStorage.removeItem(KEEP) } catch { /* 本来就没存上 */ } }

/** AES-GCM：前 12 个字节是随机数，后面是密文 */
export async function unlock(key: string, data: ArrayBuffer): Promise<ArrayBuffer> {
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, k, data.slice(12))
}
