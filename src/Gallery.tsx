import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImageOff,
  ImagePlus,
  Images,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { Member } from './data'
import { dateText, today } from './schedule'
import {
  createAlbum,
  deletePhoto,
  getPhotoBlob,
  toggleLike,
  uploadPhoto,
  watchAlbums,
  watchPhotos,
  type Album,
  type Photo,
} from './photos'
import './gallery.css'

type GalleryProps = { me: Member; members: Member[]; notify: (s: string) => void }
type Close = () => void

function message(error: unknown, fallback: string) {
  return error instanceof Error && /[가-힣]/.test(error.message) ? error.message : fallback
}

function Modal({
  label,
  close,
  busy,
  children,
}: {
  label: string
  close: Close
  busy?: boolean
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      className="gallery-dialog"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      {children}
    </dialog>
  )
}

function CloseButton({ close, busy }: { close: Close; busy?: boolean }) {
  return (
    <button type="button" className="icon-btn" disabled={busy} aria-label="닫기" onClick={close}>
      <X size={22} />
    </button>
  )
}

// Only request private image bytes once a photo approaches the viewport.
function Picture({ photo, full = false }: { photo: Photo; full?: boolean }) {
  const frame = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const { id, albumId, uid } = photo
  useEffect(() => {
    let active = true
    let objectUrl: string | undefined
    setFailed(false)
    setUrl(undefined)
    async function load() {
      try {
        const blob = await getPhotoBlob(photo, full ? 'full' : 'thumb')
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      } catch {
        if (active) setFailed(true)
      }
    }
    let observer: IntersectionObserver | undefined
    if (full || !('IntersectionObserver' in window)) void load()
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return
          observer?.disconnect()
          void load()
        },
        { rootMargin: '260px' },
      )
      observer.observe(frame.current!)
    }
    return () => {
      active = false
      observer?.disconnect()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, albumId, uid, full, attempt])
  return (
    <span className="gallery-picture" ref={frame} aria-busy={!url && !failed}>
      {failed ? (
        full ? (
          <button className="secondary" onClick={() => retry(attempt + 1)}>
            사진 다시 불러오기
          </button>
        ) : (
          <ImageOff size={22} aria-label="사진을 불러오지 못했어요" />
        )
      ) : (
        url && <img src={url} alt={photo.caption || '모임 사진'} onError={() => setFailed(true)} />
      )}
    </span>
  )
}

function NewAlbum({ done, close }: { done: (id: string) => void; close: Close }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      done(await createAlbum(title, date))
    } catch (err) {
      setError(message(err, '사진첩을 만들지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.'))
      setBusy(false)
    }
  }
  return (
    <form className="gallery-new panel" onSubmit={submit}>
      <label>
        사진첩 이름
        <input
          autoFocus
          required
          maxLength={50}
          placeholder="예) 겨울방학 첫 모임"
          disabled={busy}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        모임 날짜
        <input
          type="date"
          min="2000-01-01"
          max="2099-12-31"
          required
          disabled={busy}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="secondary" type="button" disabled={busy} onClick={close}>
          취소
        </button>
        <button className="primary" disabled={busy || !title.trim() || !date}>
          {busy ? '만드는 중…' : '만들기'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function Preview({ file, remove, busy }: { file: File; remove: Close; busy: boolean }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <div className="gallery-preview">
      {url && <img src={url} alt={file.name} />}
      <button onClick={remove} disabled={busy} aria-label={file.name + ' 선택 취소'}>
        <X size={18} />
      </button>
    </div>
  )
}

function Upload({
  album,
  files,
  close,
  notify,
}: {
  album: Album
  files: File[]
  close: Close
  notify: GalleryProps['notify']
}) {
  const [queue, setQueue] = useState(files)
  const [caption, setCaption] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const busy = progress !== null
  async function send() {
    setProgress(0)
    setError('')
    const failed: File[] = []
    let reason = ''
    for (const [index, file] of queue.entries()) {
      try {
        await uploadPhoto(album.id, file, caption)
      } catch (err) {
        failed.push(file)
        reason = message(err, '연결을 확인하고 다시 올려 주세요.')
      }
      setProgress(index + 1)
    }
    setProgress(null)
    if (failed.length) {
      setError(`${failed.length}장을 올리지 못했어요. ${reason}`)
      setQueue(failed)
    } else {
      close()
      notify(`사진 ${queue.length}장을 올렸어요.`)
    }
  }
  return (
    <Modal label="사진 올리기" close={close} busy={busy}>
      <div className="gallery-upload">
        <div className="between">
          <h2>사진 올리기</h2>
          <CloseButton close={close} busy={busy} />
        </div>
        <p className="muted">
          {album.title} · {queue.length}장
        </p>
        <div className="gallery-previews">
          {queue.map((file, i) => (
            <Preview
              file={file}
              key={file.name + i}
              busy={busy}
              remove={() => (queue.length === 1 ? close() : setQueue(queue.filter((_, j) => j !== i)))}
            />
          ))}
        </div>
        <label>
          사진 설명 <span className="muted">(선택)</span>
          <textarea
            rows={3}
            maxLength={120}
            value={caption}
            disabled={busy}
            placeholder={
              queue.length === 1 ? '기억하고 싶은 순간을 적어 보세요.' : '선택한 사진에 같은 설명이 들어가요.'
            }
            onChange={(e) => setCaption(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {busy && <progress value={progress} max={queue.length} aria-label="업로드 진행률" />}
        <button className="primary" disabled={busy} onClick={send} aria-live="polite">
          {busy ? `올리는 중 ${progress} / ${queue.length}` : `${queue.length}장 올리기`}
        </button>
      </div>
    </Modal>
  )
}

function Viewer({
  photo,
  index,
  count,
  name,
  uid,
  move,
  close,
  notify,
}: {
  photo: Photo
  index: number
  count: number
  name: string
  uid: string
  move: (step: number) => void
  close: Close
  notify: GalleryProps['notify']
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [liking, setLiking] = useState(false)
  const liked = Boolean(photo.likes[uid])
  const likes = Object.keys(photo.likes).length
  async function like() {
    setLiking(true)
    setError('')
    try {
      await toggleLike(photo)
    } catch {
      setError('좋아요를 저장하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setLiking(false)
    }
  }
  async function remove() {
    setBusy(true)
    setError('')
    try {
      await deletePhoto(photo)
      close()
      notify('사진을 삭제했어요.')
    } catch {
      setError('사진을 삭제하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')
      setBusy(false)
    }
  }
  return (
    <Modal label="사진 크게 보기" close={close} busy={busy}>
      <div
        className="gallery-viewer"
        onKeyDown={(e) => {
          if (confirm || count === 1) return
          if (e.key === 'ArrowLeft') move(-1)
          if (e.key === 'ArrowRight') move(1)
        }}
      >
        <div className="gallery-author between">
          <div className="row">
            <span>{name.slice(-2)}</span>
            <strong>{name}</strong>
          </div>
          <div className="row">
            <small className="muted" aria-live="polite">
              {index + 1} / {count}
            </small>
            <CloseButton close={close} busy={busy} />
          </div>
        </div>
        <div className="gallery-stage">
          <Picture key={photo.id} photo={photo} full />
          {count > 1 && !confirm && (
            <>
              <button className="gallery-prev" aria-label="이전 사진" onClick={() => move(-1)}>
                <ChevronLeft />
              </button>
              <button className="gallery-next" aria-label="다음 사진" onClick={() => move(1)}>
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        <div className="gallery-detail">
          <div className="between">
            <button className="gallery-like" aria-pressed={liked} disabled={liking || busy} onClick={like}>
              <Heart size={24} fill={liked ? 'currentColor' : 'none'} />
              좋아요{likes ? ` ${likes}개` : ''}
            </button>
            {photo.uid === uid && !confirm && (
              <button className="icon-btn" aria-label="사진 삭제" onClick={() => setConfirm(true)}>
                <Trash2 size={20} />
              </button>
            )}
          </div>
          {photo.caption && <p>{photo.caption}</p>}
          {confirm && (
            <div className="gallery-confirm between">
              <strong>사진을 삭제할까요?</strong>
              <div className="row">
                <button className="secondary" disabled={busy} autoFocus onClick={() => setConfirm(false)}>
                  취소
                </button>
                <button className="primary" disabled={busy} onClick={remove}>
                  {busy ? '삭제 중…' : '삭제'}
                </button>
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </Modal>
  )
}

function AlbumFeed({ album, photos, me, members, notify }: GalleryProps & { album: Album; photos: Photo[] }) {
  const picker = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [selected, setSelected] = useState<string>()
  const index = photos.findIndex((photo) => photo.id === selected)
  const current = photos[index]
  const author = (photo: Photo) => members.find((member) => member.uid === photo.uid)?.name ?? '멤버'
  return (
    <>
      <div className="gallery-meta between">
        <div>
          <h2>{album.title}</h2>
          <p className="muted">
            {dateText(album.date)} · 사진 {photos.length}장
          </p>
        </div>
        <input
          type="file"
          hidden
          ref={picker}
          multiple
          accept="image/*"
          aria-label="올릴 사진 선택"
          onChange={(e) => {
            setFiles(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <button className="primary" onClick={() => picker.current?.click()}>
          <ImagePlus size={18} />
          사진 올리기
        </button>
      </div>
      {photos.length === 0 ? (
        <div className="gallery-empty panel">
          <Camera size={42} strokeWidth={1.5} />
          <h3>첫 사진을 올려 보세요</h3>
          <p className="muted">한 번에 여러 장을 고를 수 있어요.</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              aria-label={`${author(photo)}의 사진 ${i + 1} 크게 보기`}
              onClick={() => setSelected(photo.id)}
            >
              <Picture photo={photo} />
            </button>
          ))}
        </div>
      )}
      {files.length > 0 && <Upload album={album} files={files} notify={notify} close={() => setFiles([])} />}
      {current && (
        <Viewer
          photo={current}
          uid={me.uid}
          name={author(current)}
          index={index}
          count={photos.length}
          close={() => setSelected(undefined)}
          notify={notify}
          move={(step) => setSelected(photos[(index + step + photos.length) % photos.length].id)}
        />
      )}
    </>
  )
}

export default function Gallery(props: GalleryProps) {
  const [albums, setAlbums] = useState<Album[]>()
  const [images, setImages] = useState<Record<string, Photo[]>>({})
  const [selected, setSelected] = useState<string>()
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const album = albums?.find((item) => item.id === selected) ?? albums?.[0]
  useEffect(() => {
    const subscriptions = new Map<string, Close>()
    const error = () => setFailed(true)
    const unsubscribe = watchAlbums((list) => {
      setAlbums(list)
      for (const { id } of list) {
        if (!subscriptions.has(id)) {
          subscriptions.set(
            id,
            watchPhotos(id, (photos) => setImages((prev) => ({ ...prev, [id]: photos })), error),
          )
        }
      }
    }, error)
    return () => {
      unsubscribe()
      subscriptions.forEach((stop) => stop())
    }
  }, [attempt])

  return (
    <section className="gallery-page">
      <div className="gallery-head between">
        <h1 className="page-title">사진첩</h1>
        {!creating && (
          <button className={album ? 'secondary' : 'primary'} onClick={() => setCreating(true)}>
            <Plus size={18} />
            사진첩 만들기
          </button>
        )}
      </div>
      {creating && (
        <NewAlbum
          close={() => setCreating(false)}
          done={(id) => {
            setSelected(id)
            setCreating(false)
            props.notify('사진첩을 만들었어요.')
          }}
        />
      )}
      {failed ? (
        <div className="gallery-empty panel">
          <p role="alert">사진첩을 불러오지 못했어요.</p>
          <button
            className="secondary"
            onClick={() => {
              setFailed(false)
              retry(attempt + 1)
            }}
          >
            다시 시도
          </button>
        </div>
      ) : !albums ? (
        <p className="muted" role="status">
          사진첩을 불러오는 중…
        </p>
      ) : !album ? (
        !creating && (
          <div className="gallery-empty panel">
            <Images size={46} strokeWidth={1.5} />
            <h2>첫 모임 사진을 모아 봐요</h2>
            <p className="muted">
              모임 날짜와 이름으로 사진첩을 만들면
              <br />
              여덟 명이 함께 사진을 올릴 수 있어요.
            </p>
          </div>
        )
      ) : (
        <>
          <div className="gallery-albums" aria-label="모임별 사진첩">
            {albums.map((item) => {
              const cover = images[item.id]?.[0]
              return (
                <button
                  key={item.id}
                  aria-label={item.title}
                  aria-pressed={album.id === item.id}
                  onClick={() => setSelected(item.id)}
                >
                  <span>{cover ? <Picture photo={cover} /> : <Images size={24} />}</span>
                  <strong>{item.title}</strong>
                </button>
              )
            })}
          </div>
          {images[album.id] ? (
            <AlbumFeed key={album.id} album={album} photos={images[album.id]} {...props} />
          ) : (
            <p className="muted" role="status">
              사진을 불러오는 중…
            </p>
          )}
        </>
      )}
    </section>
  )
}
