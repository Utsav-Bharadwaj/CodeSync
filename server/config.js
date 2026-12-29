export const production = process.env.NODE_ENV === 'production'
export function publicOrigin(env){
  const url = new URL(env.APP_ORIGIN || env.RENDER_EXTERNAL_URL)
  if(url.protocol!=='https:' || url.username || url.password || url.pathname!=='/' || url.search || url.hash)
    throw new Error('Set an HTTPS origin without a path')
  return url.origin
}
const origin=production?publicOrigin(process.env):null
export function allowed(headers,ws=false){
  const host=headers.host
  if(production){
    return host===new URL(origin).host && (headers.origin===origin || (!ws && !headers.origin))
  }
  return /^(127\.0\.0\.1|localhost):\d+$/.test(host) && (headers.origin==='http://'+host || (!ws && !headers.origin))
}
