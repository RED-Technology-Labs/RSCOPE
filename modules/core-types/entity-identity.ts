export function domainEntityId(host: string) {
  return 'domain:' + host.toLowerCase().replace(/\.$/, '')
}

export function addressEntityId(address: string) {
  if (address.includes(':')) {
    try {
      const canonical = new URL('http://[' + address + ']/').hostname.slice(1, -1)
      if (canonical.startsWith('::ffff:')) {
        const [upper, lower] = canonical.slice(7).split(':').map(segment => Number.parseInt(segment, 16))
        return 'ip:::ffff:' + [upper >> 8, upper & 255, lower >> 8, lower & 255].join('.')
      }
      return 'ip:' + canonical
    } catch {
      return 'ip:' + address
    }
  }
  return 'ip:' + address
}
