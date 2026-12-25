import { useMemo, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import type { Identity } from '../../contracts/identity'
import { settingTarget } from '../../dialogs/settingsIndex'
import { avatarUrl, randomAvatarSeed } from './avatar'

export function Avatar({ person }: { person: Identity }) {
  const { avatar, avatarSeed } = person
  const src = useMemo(() => avatar ?? avatarUrl(avatarSeed ?? 0), [avatar, avatarSeed])
  return (
    <span className="personal-avatar" aria-hidden>
      <img src={src} alt="" />
    </span>
  )
}

async function thumbnail(file: File) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error('请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const ctx = canvas.getContext('2d')!
    const side = Math.min(bitmap.width, bitmap.height)
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    )
    return canvas.toDataURL('image/webp', 0.9)
  } finally {
    bitmap.close()
  }
}

interface Props {
  person: Identity
  change: (person: Identity) => void
  onReading: (busy: boolean) => void
}

export function IdentityFields({ person, change, onReading }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  async function upload(image?: File) {
    if (!image) return
    setError('')
    onReading(true)
    try {
      change({ ...person, avatar: await thumbnail(image) })
    } catch (reason) {
      setError(
        reason instanceof Error && !(reason instanceof DOMException)
          ? reason.message
          : '这张图片无法读取，请换一张。',
      )
    } finally {
      onReading(false)
    }
  }
  return (
    <>
      <div className="personal-fields">
        <div {...settingTarget('avatar')}>
          <button
            type="button"
            className="avatar-upload"
            aria-label="选择头像"
            title="选择头像"
            onClick={() => file.current?.click()}
          >
            <Avatar person={person} />
            <span className="avatar-camera">
              <Camera />
            </span>
          </button>
          <input
            hidden
            type="file"
            ref={file}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        <label {...settingTarget('name')}>
          名字
          <input
            required
            maxLength={40}
            autoComplete="nickname"
            value={person.name}
            placeholder="输入你的名字"
            onChange={(e) => change({ ...person, name: e.target.value })}
          />
        </label>
      </div>
      <button
        type="button"
        className="avatar-action"
        onClick={() =>
          change(
            person.avatar
              ? { ...person, avatar: null }
              : { ...person, avatarSeed: randomAvatarSeed() },
          )
        }
      >
        {person.avatar ? '移除头像' : '换一个'}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
