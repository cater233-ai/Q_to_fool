import { toSvg } from 'jdenticon/browser'

export function randomAvatarSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

export function avatarUrl(seed: number) {
  const svg = toSvg(seed, 192, { padding: 0.15, saturation: { color: 0.58 } })
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}
